"""Conversation workflow as a LangGraph state machine.

    START ──(no customer text yet)──▶ greet ──▶ END
      └────(customer spoke)────────▶ understand ──▶ decide ──▶ END

Each customer turn runs the graph once. `understand` calls the analyzer (LLM);
`decide` is deterministic, so the agent never improvises order details.

The opening line reads items, amount AND delivery address (in short sentences with pauses), so a single
"yes" confirms the order:

    confirm_order ──yes───────────────────────────────────────────────▶ ✅ confirmed
         ├─ change address ─▶ collect_address ─▶ confirm_address ─yes─▶ ✅ confirmed
         ├─ plain "no" ─▶ clarify_no ("cancel, or change the address?")
         └─ "change my number" ─▶ politely pointed to the website (not done on the call), then on with the call

Once the customer has agreed, the agent never asks them to confirm again.
Outcomes: confirmed · cancelled · callback · wrong_number · unreachable

Guards against deciding on the wrong words:
  * filler ("hmm", "mhmm", a lone "thank you") never decides anything; the agent just asks again.
  * off-topic or unclear replies get a polite redirect; only MAX_UNCLEAR of them in a row end the call
    (as "unreachable", which schedules a retry; it never cancels the order).
  * a doubtful yes/no, "call me later" and "wrong number" are checked once (stage `verify`) before the
    order is changed or the call is ended.
"""

import operator
import re
import time
from functools import lru_cache
from typing import Annotated, Any, Literal, TypedDict

from langchain_core.runnables import RunnableConfig
from langgraph.graph import END, START, StateGraph

from ..orvello import OrderInfo
from . import script
from .analyzer import Analyzer, TurnAnalysis

Stage = Literal["greeting", "confirm_order", "clarify_no", "confirm_address", "collect_address", "verify", "done"]
Outcome = Literal["confirmed", "cancelled", "callback", "wrong_number", "unreachable"]

MAX_UNCLEAR = 3  # off-topic / not understood replies in a row before the call ends (and is retried later)
MAX_FILLER = 3   # "hmm"-only replies in a row before the call ends (and is retried later)
_EXPLICIT_CANCEL = re.compile(
    r"(cancel|کینسل|منسوخ|don'?t want|nahi chahiye|nahin chahiye|نہیں چاہیے|mat bhej|نہ بھیج)", re.I
)


class CallState(TypedDict, total=False):
    order: OrderInfo
    store: str
    lang: str
    gender: str
    recorded: bool              # the call is recorded — the greeting says so
    stage: Stage
    customer_text: str | None
    analysis: TurnAnalysis | None
    reply: str
    outcome: Outcome | None
    new_address: str | None
    agreed: bool                # customer already said yes to the order
    unclear_count: int
    filler_count: int
    pending: Outcome | None     # in stage `verify`: the outcome waiting for a second "yes"
    resume_stage: Stage | None  # in stage `verify`: where the conversation goes back to on "no"
    llm_ms: int
    history: Annotated[list[dict[str, str]], operator.add]


def _route(state: CallState) -> str:
    return "understand" if state.get("customer_text") else "greet"


def _script(state: CallState):
    return script.for_language(state.get("lang", "en"), state.get("gender", "male"))


async def greet(state: CallState) -> dict[str, Any]:
    line = _script(state).greeting(state["order"], state["store"], recorded=state.get("recorded", False))
    return {"stage": "confirm_order", "reply": line, "unclear_count": 0, "filler_count": 0, "agreed": False,
            "history": [{"role": "agent", "text": script.plain(line)}]}


async def understand(state: CallState, config: RunnableConfig) -> dict[str, Any]:
    analyzer: Analyzer = config["configurable"]["analyzer"]
    text = state["customer_text"] or ""
    last_agent = next((h["text"] for h in reversed(state.get("history", [])) if h["role"] == "agent"), "")
    started = time.perf_counter()
    analysis = await analyzer.analyze(
        order=state["order"], stage=state["stage"], last_agent_line=last_agent, customer_text=text,
        lang=state.get("lang", "en"),
    )
    return {
        "analysis": analysis,
        "llm_ms": int((time.perf_counter() - started) * 1000),
        "history": [{"role": "customer", "text": text}],
    }


def _finish(state: CallState, outcome: Outcome, **extra: Any) -> dict[str, Any]:
    return {"stage": "done", "outcome": outcome, "reply": _script(state).CLOSING[outcome], **extra}


def _confirmed(state: CallState, before: str = "", **extra: Any) -> dict[str, Any]:
    done = _finish(state, "confirmed", **extra)
    done["reply"] = f"{before} {done['reply']}".strip()
    return done


def _verify(state: CallState, pending: Outcome, stage: str) -> dict[str, Any]:
    """Ask once more before an outcome that changes the order or ends the call."""
    return {"stage": "verify", "pending": pending, "resume_stage": stage, "reply": _script(state).verify(pending)}


def _from_verify(state: CallState, a: TurnAnalysis) -> dict[str, Any] | None:
    """The answer to the "just to be sure…" question. None: not a yes/no, handle it as a normal turn."""
    pending, back = state.get("pending"), state.get("resume_stage") or "confirm_order"
    lines = _script(state)
    same = {"callback": "callback_later", "wrong_number": "wrong_person"}.get(pending or "")
    if a.intent == "confirm" or same and a.intent == same:
        return _confirmed(state) if pending == "confirmed" else _finish(state, pending)
    if a.intent == "cancel":
        if pending == "confirmed":  # "no, don't confirm": cancel, or a different address?
            return {"stage": "clarify_no", "reply": lines.clarify_no()}
        if pending == "cancelled":  # "no, don't cancel": back to confirming it
            return {"stage": "confirm_order", "reply": lines.reask("confirm_order")}
        return {"stage": back, "reply": lines.carry_on(back)}  # not a callback / wrong number after all
    if a.intent == "hold":
        return {"reply": lines.hold()}
    if a.intent in ("filler", "unclear", "off_topic"):  # still waiting for that yes or no
        key, limit = ("filler_count", MAX_FILLER) if a.intent == "filler" else ("unclear_count", MAX_UNCLEAR)
        n = state.get(key, 0) + 1
        out = _finish(state, "unreachable") if n >= limit else {"reply": lines.verify(pending)}
        out[key] = n
        return out
    return None


async def decide(state: CallState) -> dict[str, Any]:
    a = state["analysis"] or TurnAnalysis(intent="unclear")
    stage = state["stage"]
    text = state["customer_text"] or ""
    lines = _script(state)
    agreed = bool(state.get("agreed")) or (
        stage == "confirm_order"
        and (a.intent == "confirm" and a.certain or a.agrees and a.intent in ("change_phone", "change_address"))
    )
    state = {**state, "agreed": agreed}

    update: dict[str, Any] | None = _from_verify(state, a) if stage == "verify" else None
    if update is None and stage == "verify":
        stage = state.get("resume_stage") or "confirm_order"  # they said something else: carry on from there
        state = {**state, "stage": stage}

    if update is not None:
        pass
    elif a.intent == "wrong_person":
        update = _verify(state, "wrong_number", stage)
    elif a.intent == "callback_later":
        update = _verify(state, "callback", stage)
    elif a.intent == "cancel" and stage == "confirm_order" and not _EXPLICIT_CANCEL.search(text):
        # The question included the address, so a bare "no" could mean either — ask which.
        update = {"stage": "clarify_no", "reply": lines.clarify_no()}
    elif a.intent == "cancel" and stage == "confirm_address" and not _EXPLICIT_CANCEL.search(text):
        update = {"stage": "collect_address", "reply": lines.ask_new_address()}  # the new address was misheard
    elif a.intent == "cancel":
        update = _finish(state, "cancelled") if a.certain else _verify(state, "cancelled", stage)
    elif a.intent == "change_address" or stage == "collect_address" and a.new_address:
        if a.new_address:
            update = {"stage": "confirm_address", "new_address": a.new_address,
                      "reply": lines.read_back_new_address(a.new_address)}
        else:
            update = {"stage": "collect_address", "reply": lines.ask_new_address()}
    elif a.intent == "change_phone":
        # Not something the confirmation call does — point them to the website, then carry on.
        redirect = lines.phone_redirect()
        update = _confirmed(state, redirect) if agreed else {"reply": f"{redirect} {lines.reask(stage)}"}
    elif a.intent == "confirm" and stage in ("confirm_order", "confirm_address", "clarify_no"):
        update = _confirmed(state) if a.certain or agreed else _verify(state, "confirmed", stage)
    elif a.intent == "hold":
        update = {"reply": lines.hold()}  # wait for the rest; not counted as unclear
    elif a.intent == "question":
        update = {"reply": f"{lines.speakable(a.answer or '')} {lines.reask(stage)}".strip()}
    elif a.intent == "filler":
        # "hmm" / "mhmm" / a lone "thank you": they are listening, not answering. Ask again, decide nothing.
        fillers = state.get("filler_count", 0) + 1
        update = _finish(state, "unreachable") if fillers >= MAX_FILLER else {"reply": lines.after_filler(stage)}
        update["filler_count"] = fillers
    else:
        unclear = state.get("unclear_count", 0) + 1
        if unclear >= MAX_UNCLEAR:
            update = _finish(state, "unreachable")
        elif a.intent == "off_topic":
            update = {"reply": lines.off_topic(stage, state["store"])}
        else:
            update = {"reply": lines.not_understood(stage)}
        update["unclear_count"] = unclear

    if a.intent not in ("unclear", "off_topic") and "unclear_count" not in update:
        update["unclear_count"] = 0
    if a.intent != "filler" and "filler_count" not in update:
        update["filler_count"] = 0
    update["agreed"] = agreed
    update["customer_text"] = None
    update["history"] = [{"role": "agent", "text": script.plain(update["reply"])}]
    return update


@lru_cache(maxsize=1)
def build_graph():
    """Compiled once and shared: the graph is stateless (each call passes its own state in)."""
    g = StateGraph(CallState)
    g.add_node("greet", greet)
    g.add_node("understand", understand)
    g.add_node("decide", decide)
    g.add_conditional_edges(START, _route, {"greet": "greet", "understand": "understand"})
    g.add_edge("greet", END)
    g.add_edge("understand", "decide")
    g.add_edge("decide", END)
    return g.compile()


class Conversation:
    """Holds one call's state and advances it one turn at a time."""

    def __init__(
        self, order: OrderInfo, store: str, analyzer: Analyzer, graph=None, lang: str = "en", gender: str = "male",
        recorded: bool = False,
    ):
        self.graph = graph or build_graph()
        self.analyzer = analyzer
        self.state: CallState = {
            "order": order, "store": store, "lang": lang, "gender": gender, "recorded": recorded,
            "stage": "greeting", "history": [],
        }

    @property
    def done(self) -> bool:
        return self.state.get("stage") == "done"

    @property
    def lang(self) -> str:
        return self.state.get("lang", "en")

    async def start(self) -> str:
        self.state = await self.graph.ainvoke(self.state, {"configurable": {"analyzer": self.analyzer}})
        return self.state["reply"]

    async def reply_to(self, customer_text: str, lang: str | None = None) -> str:
        """`lang` switches the agent to the customer's language for this and later turns."""
        self.state = await self.graph.ainvoke(
            {**self.state, "customer_text": customer_text, "lang": lang or self.lang},
            {"configurable": {"analyzer": self.analyzer}},
        )
        return self.state["reply"]
