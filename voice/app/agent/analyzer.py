"""Understands what the customer just said.

`LLMAnalyzer` uses an LLM through LangChain with structured output: OpenAI (gpt-6-luna, fast mode) first,
Groq as its backup. `RuleAnalyzer` is a keyword fallback so the pipeline still works without any key (and in tests).
Both handle English, Urdu script and Roman Urdu.
"""

import logging
import re
from typing import Literal, Protocol

from pydantic import BaseModel, Field

from ..orvello import OrderInfo

log = logging.getLogger("orvello.analyzer")

Intent = Literal[
    "confirm", "cancel", "change_address", "change_phone", "question", "callback_later", "wrong_person", "hold",
    "filler", "off_topic", "unclear",
]

# Sounds people make while listening ("hmm", "mhmm", "acha") and the "thank you" speech-to-text invents from
# line noise. On their own they are neither a yes nor a no, so they never decide an order.
_FILLER = re.compile(
    r"^\W*((h+m+|m+h+m+|m{2,}|uh+|um+|uhm+|ah+|aha|oh+|ach+a+|accha|hm+|ہم+|اچھا|او+|آ+|"
    r"thanks?|thank you|thank you so much|shukriy?a|شکریہ|you|bye|ok ok|okay okay)\W*)+$",
    re.I,
)


def is_filler(text: str) -> bool:
    """True for a reply that is only listening sounds or noise-like politeness (or nothing at all)."""
    return not text.strip() or bool(_FILLER.search(text.strip()))


# A lone "ok" / "theek" is often "I hear you" rather than "confirm my order": worth one more check.
_WEAK = re.compile(r"^\W*(hmm+\W*)?(ok+|okay|k|theek|thik|right|alright|acha ok|ٹھیک|اوکے)\W*$", re.I)


def _settle(text: str, a: "TurnAnalysis") -> "TurnAnalysis":
    if a.intent in ("confirm", "cancel") and a.certain and _WEAK.search(text.strip()):
        return a.model_copy(update={"certain": False})
    return a


class TurnAnalysis(BaseModel):
    intent: Intent = Field(description="What the customer wants, given the question they were just asked.")
    agrees: bool = Field(
        default=False,
        description="True when the customer ALSO accepts the order while asking for a change "
        "(\"yes, but change my number\", \"haan theek hai, bas address badalna hai\").",
    )
    certain: bool = Field(
        default=True,
        description="False when the reply is very short, mumbled, half-heard or could mean something else, "
        "so the agent should check once more before confirming or cancelling.",
    )
    new_address: str | None = Field(
        default=None,
        description=(
            "Full new delivery address if the customer gave one, written in English letters the way it would "
            "appear on a Pakistani parcel label. Fix obvious speech-to-text misspellings of common words and "
            "place names (Galuni/Qaluni → Colony, Pilal → Bilal, Goldberg → Gulberg). Never invent or change "
            "house, street or plot numbers."
        ),
    )
    answer: str | None = Field(
        default=None,
        description=(
            "Only for intent=question: a short, polite answer (1-2 sentences) in the language given in the "
            "instructions. A statement only, never a question: the agent asks its own question right after it."
        ),
    )


class Analyzer(Protocol):
    name: str

    async def analyze(
        self, *, order: OrderInfo, stage: str, last_agent_line: str, customer_text: str, lang: str = "en"
    ) -> TurnAnalysis: ...


SYSTEM_PROMPT = """You are the understanding module of a phone agent for {store}, a Pakistani online store.
The agent is calling a customer to confirm a Cash on Delivery order. Customers answer in English, Urdu,
Roman Urdu or a mix ("haan ji confirm kar do", "nahi cancel kar do"), and speech-to-text may contain mistakes.

Order: {order_number} · {items} · total Rs {total} · deliver to {address}, {city} · phone {phone}.
Current step: {stage_help}

Read the customer's WHOLE reply before deciding: people start with filler ("hmm", "acha", "well") or change
their mind mid-sentence ("yes... actually no, cancel it"). The final decision in the reply wins.

Intents:
- confirm: clear agreement. Pakistani customers agree with: yes, ji, jee, haan, haan ji, haan bhai, ji bilkul,
  theek hai, okay ji, sure, kar do / kar dein, bhej do / bhej dein, chalo, done, correct, sahi hai.
  "thank you" / "shukriya" counts ONLY together with an agreement word ("haan ji, shukriya"); on its own it is
  filler, because speech-to-text often invents "thank you" from line noise.
- cancel: no / nahi / nahi chahiye / cancel kar do / mat bhejo / galti se order hua
- change_address: wants delivery at a different address (put it in new_address if given)
- change_phone: wants to change their phone number / contact details (the agent can't do it on the call)
- question: asks something (delivery time, price, returns, "what is my address?", "please confirm my address
  first" = wants to HEAR the address on file, not change it). Put a short answer in `answer`, {answer_style}.
  Facts: delivery 2-5 working days, pay cash to the rider, free delivery over Rs 3,000, 7-day returns.
- callback_later: busy, call later, driving
- wrong_person: says they did not order / wrong number / not {name}
- hold: asks the agent to wait, or the reply is clearly cut off mid-sentence ("I'd like to update my", "haan
  lekin"), so they are still talking
- filler: only listening sounds or politeness with no answer: hmm, mhmm, uh, acha, oh, thank you, shukriya
- off_topic: a real sentence that has nothing to do with the question (greets back, "hello?", "kaun?", talks
  about something else). A question about the order or the store is `question`, not off_topic.
- unclear: noise or words that cannot be understood

Set certain=false when you are not sure: a one-word or mumbled reply, a reply that might be filler, or one that
seems cut off. Set certain=true for a clear answer ("haan ji confirm kar dein", "nahi, cancel kar do").

Set agrees=true when the customer accepts the order AND asks for a change in the same reply.
When the agent read back a NEW address and the customer says "no / galat hai", that means it should be said
again (change_address), not cancel.

Never invent order details."""

STAGE_HELP = {
    "confirm_order": "the agent read the order (items, amount, delivery address) and asked whether to confirm it.",
    "clarify_no": "the customer said no; the agent asked whether they want to cancel or change the delivery address.",
    "confirm_address": "the agent read back the customer's NEW address and asked if it is correct.",
    "collect_address": "the agent asked the customer to say their new address. Anything that sounds like a "
    "house, street, area or city (even if speech-to-text garbled it, e.g. \"How's 24? That's our garden.\") is "
    "change_address with new_address written as it was heard; the agent reads it back for confirmation.",
    "verify": "the agent asked once more to be sure (\"just to be sure, shall I confirm / cancel your order?\" or "
    "\"shall we call you back later?\"). yes = confirm, no = cancel.",
}

LANGUAGE = {
    "en": {"answer_style": "in simple English"},
    "ur": {
        "answer_style": (
            "in simple, natural Urdu script with numbers as Urdu words, never digits (e.g. delivery: "
            "\"آپ کا آرڈر دو سے پانچ ورکنگ دن میں پہنچ جائے گا۔\")"
        )
    },
}


def openai_llm(api_key: str, model: str, reasoning_effort: str = "none"):
    """OpenAI (e.g. gpt-6-luna) in fast mode: no extra reasoning, short timeout."""
    from langchain_openai import ChatOpenAI

    extra = {"reasoning_effort": reasoning_effort} if reasoning_effort else {}
    return ChatOpenAI(
        api_key=api_key, model=model, max_tokens=400, max_retries=0, timeout=6, **extra
    ).with_structured_output(TurnAnalysis, method="json_schema")


def groq_llm(api_key: str, model: str):
    from langchain_groq import ChatGroq

    # json_schema = Groq's constrained decoding, so the reply is always valid JSON for TurnAnalysis.
    # reasoning_effort=low: gpt-oss thinks less on this simple task → fewer tokens, lower latency.
    extra = {"reasoning_effort": "low"} if model.startswith("openai/gpt-oss") else {}
    return ChatGroq(
        api_key=api_key, model=model, temperature=0, max_tokens=600, max_retries=0, timeout=6, **extra
    ).with_structured_output(TurnAnalysis, method="json_schema")


class LLMAnalyzer:
    """Asks the LLMs in order (main one first, e.g. OpenAI gpt-6-luna, then Groq as backup), then falls back
    to keyword rules. A stalled or failed request never leaves the customer in silence for long."""

    def __init__(self, backends: list[tuple[str, object]], store: str):
        if not backends:
            raise ValueError("LLMAnalyzer needs at least one LLM")
        self.store = store
        self._backends = backends
        self.name = backends[0][0]
        self._fallback = RuleAnalyzer()

    async def analyze(
        self, *, order: OrderInfo, stage: str, last_agent_line: str, customer_text: str, lang: str = "en"
    ) -> TurnAnalysis:
        if is_filler(customer_text):  # "hmm" / "thank you": no LLM round trip, never a decision
            return TurnAnalysis(intent="filler", certain=False)
        items = ", ".join(f"{i.name} x{i.quantity}" for i in order.items) or "items"
        system = SYSTEM_PROMPT.format(
            store=self.store,
            order_number=order.order_number,
            items=items,
            total=f"{order.total:,}",
            address=" ".join(order.address.split()),
            city=order.city,
            phone=order.phone,
            stage_help=STAGE_HELP.get(stage, stage),
            name=order.first_name,
            **LANGUAGE.get(lang, LANGUAGE["en"]),
        )
        messages = [
            ("system", system),
            ("user", f'Agent said: "{last_agent_line}"\nCustomer replied: "{customer_text}"'),
        ]
        # One backend gets a second try; with a backup, a failure moves straight on to it.
        attempts = self._backends if len(self._backends) > 1 else self._backends * 2
        for name, llm in attempts:
            try:
                result = await llm.ainvoke(messages)
                result = result if isinstance(result, TurnAnalysis) else TurnAnalysis.model_validate(result)
                return _settle(customer_text, result)
            except Exception as exc:  # a malformed reply or a network blip must not break the call
                log.warning("%s analysis failed: %s", name, str(exc)[:200])
        return await self._fallback.analyze(
            order=order, stage=stage, last_agent_line=last_agent_line, customer_text=customer_text, lang=lang
        )


class RuleAnalyzer:
    """Keyword matching for English, Urdu script and Roman Urdu (used without a Groq key, and in tests)."""

    name = "rules"

    _WRONG = re.compile(r"(غلط نمبر|wrong number|maine order nahi|میں نے آرڈر نہیں)", re.I)
    _CALLBACK = re.compile(r"(بعد میں|baad mein|busy|مصروف|later)", re.I)
    _ADDRESS = re.compile(r"(ایڈریس|پتہ|address|pata)", re.I)
    _CANCEL = re.compile(
        r"(نہیں|نہی|کینسل|منسوخ|\bnahi\b|\bnahin\b|\bnai\b|\bno\b|cancel|mat bhej|don'?t want)", re.I
    )
    _CONFIRM = re.compile(
        r"(جی|ہاں|ہان|ٹھیک|درست|صحیح|کنفرم|بھیج|بالکل|\bji\b|\bjee\b|haan|\bhan\b|theek|thik|\byes\b|"
        r"\byeah\b|\bsure\b|\bok(ay)?\b|go ahead|confirm|correct|\bright\b|sahi|bilkul|chalo|"
        r"\bdone\b|kar do|kar dein|bhej do|bhej dein)",
        re.I,
    )
    _PHONE = re.compile(r"(number|phone|mobile|contact|نمبر|فون|موبائل)", re.I)
    _CHANGE = re.compile(r"(change|different|another|new|update|badal|بدل|تبدیل|دوسرا|دوسرے|نیا)", re.I)
    _QUESTION = re.compile(r"(کب|کتنے|کیسے|kab|kitne|\bwhen\b|\bhow\b|\?|؟)", re.I)
    _HOLD = re.compile(
        r"^\W*((please|hold on|wait|just|a|one|second|sec|minute|moment|ek|ruk(ein|o)|ایک|منٹ|رکیں)\W*)+$", re.I
    )
    _ANSWER = {
        "en": "Your order will arrive in two to five working days, and you pay the rider in cash.",
        "ur": "آپ کا آرڈر دو سے پانچ دن میں پہنچ جائے گا اور ادائیگی رائیڈر کو نقد کرنی ہے۔",
    }

    async def analyze(
        self, *, order: OrderInfo, stage: str, last_agent_line: str, customer_text: str, lang: str = "en"
    ) -> TurnAnalysis:
        text = customer_text.strip()
        if not text:
            return TurnAnalysis(intent="unclear")
        if is_filler(text):
            return TurnAnalysis(intent="filler", certain=False)
        if self._HOLD.search(text):
            return TurnAnalysis(intent="hold")
        if self._PHONE.search(text) and self._CHANGE.search(text):
            return TurnAnalysis(intent="change_phone", agrees=bool(self._CONFIRM.search(text)))
        if stage == "collect_address":
            return TurnAnalysis(intent="change_address", new_address=text) if len(text) >= 8 else TurnAnalysis(intent="unclear")
        if self._WRONG.search(text):
            return TurnAnalysis(intent="wrong_person")
        if self._CALLBACK.search(text):
            return TurnAnalysis(intent="callback_later")
        if self._ADDRESS.search(text) and (self._CANCEL.search(text) or self._CHANGE.search(text)):
            return TurnAnalysis(intent="change_address", agrees=bool(self._CONFIRM.search(text)))
        if stage == "clarify_no" and self._ADDRESS.search(text):
            return TurnAnalysis(intent="change_address")
        if self._CANCEL.search(text):
            return TurnAnalysis(intent="cancel")
        if self._CONFIRM.search(text):
            return _settle(text, TurnAnalysis(intent="confirm"))
        if self._QUESTION.search(text):
            return TurnAnalysis(intent="question", answer=self._ANSWER.get(lang, self._ANSWER["en"]))
        if len(text.split()) >= 3:  # a real sentence, just not about the order
            return TurnAnalysis(intent="off_topic")
        return TurnAnalysis(intent="unclear")
