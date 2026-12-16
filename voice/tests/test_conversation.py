import asyncio

import pytest

from app.agent.analyzer import RuleAnalyzer, TurnAnalysis
from app.agent.graph import Conversation
from app.agent.script import PAUSE, for_language, plain
from app.orvello import OrderInfo, OrderItem

ORDER = OrderInfo(
    id=1,
    order_number="NR-10241",
    customer_name="Ahmed Khan",
    phone="+923001234567",
    city="Lahore",
    address="House 12, Street 4, Johar Town",
    total=4698,
    status="pending",
    items=[OrderItem("AirFlow TWS Earbuds", 1, 2799), OrderItem("Vintage Leather Bifold Wallet", 1, 1899)],
)


def run(coro):
    return asyncio.run(coro)


async def talk(*lines: str, analyzer=None, lang="en") -> Conversation:
    convo = Conversation(ORDER, "Noor Lifestyle", analyzer or RuleAnalyzer(), lang=lang)
    await convo.start()
    for line in lines:
        await convo.reply_to(line)
    return convo


def agent_lines(convo: Conversation) -> list[str]:
    return [h["text"] for h in convo.state["history"] if h["role"] == "agent"]


class ScriptedAnalyzer:
    """Stands in for the Groq LLM."""

    name = "scripted"

    def __init__(self, *results: TurnAnalysis):
        self.results = list(results)
        self.seen: list[dict] = []

    async def analyze(self, **kwargs):
        self.seen.append(kwargs)
        return self.results.pop(0)


# ------------------------------------------------------------------ the opening line


def test_english_greeting_is_short_sentences_with_pauses():
    line = run(Conversation(ORDER, "Noor Lifestyle", RuleAnalyzer()).start())
    assert line.split(PAUSE) == [
        "Hi Ahmed, this is Noor Lifestyle.",
        "You ordered AirFlow TWS Earbuds and 1 more item, 4,698 rupees, cash on delivery.",
        "We'll deliver it to House 12, Street 4, Johar Town, Lahore.",
        "Shall I confirm your order?",
    ]


def test_pause_marks_never_reach_the_transcript():
    convo = run(talk())
    assert PAUSE not in convo.state["history"][0]["text"]
    assert plain(convo.state["reply"]).startswith("Hi Ahmed, this is Noor Lifestyle. You ordered")


def test_urdu_greeting_spells_out_the_amount_and_includes_the_address():
    line = run(Conversation(ORDER, "Noor Lifestyle", RuleAnalyzer(), lang="ur").start())
    assert "Ahmed" in line and "چار ہزار چھ سو اٹھانوے روپے" in line and "Johar Town" in line
    assert "بات کر رہا ہوں" in line


# ------------------------------------------------- issue 3/4: one yes, no repeat


@pytest.mark.parametrize("yes", [
    "Yes, please confirm it.", "Yeah sure", "Okay, go ahead",
    # issue 2: Pakistani ways of saying yes
    "Theek hai", "Okay ji", "Haan bhai", "Haan confirm karo", "Ji bilkul", "Haan ji, shukriya",
    "جی ہاں", "ٹھیک ہے",
])
def test_a_single_yes_confirms_the_order(yes):
    convo = run(talk(yes))
    assert convo.done and convo.state["outcome"] == "confirmed"
    assert len(agent_lines(convo)) == 2  # greeting + goodbye, nothing asked twice


@pytest.mark.parametrize("filler", ["hmm", "Mhmm.", "Hmm, acha", "Thank you.", "Thanks", "Shukriya", "شکریہ", "ہمم", "uh"])
def test_filler_never_decides_the_order(filler):
    """A listening sound, or the "thank you" speech-to-text invents from line noise, is not a yes."""
    convo = run(talk(filler))
    assert not convo.done and convo.state["stage"] == "confirm_order"
    assert convo.state["filler_count"] == 1 and convo.state["unclear_count"] == 0
    assert convo.state["reply"] == "Shall I confirm your order, yes or no?"
    run(convo.reply_to("Yes, confirm it"))
    assert convo.state["outcome"] == "confirmed"


def test_only_filler_ends_the_call_as_unreachable_never_cancelled():
    convo = run(talk("hmm", "mhmm"))
    assert not convo.done
    run(convo.reply_to("hmm"))
    assert convo.done and convo.state["outcome"] == "unreachable"


def test_off_topic_reply_is_redirected_to_the_question():
    convo = run(talk("Hello hello who is this speaking"))
    assert not convo.done and convo.state["unclear_count"] == 1
    assert convo.state["reply"].startswith("I'm calling from Noor Lifestyle only about your order.")
    run(convo.reply_to("Yes, confirm it"))
    assert convo.state["outcome"] == "confirmed"


class _DoubtfulAnalyzer(RuleAnalyzer):
    """The rule analyzer, but every yes / no is marked uncertain (as the LLM does for a mumbled reply)."""

    async def analyze(self, **kw):
        a = await super().analyze(**kw)
        return a.model_copy(update={"certain": False}) if a.intent in ("confirm", "cancel") else a


@pytest.mark.parametrize("weak", ["ok", "Okay.", "hmm ok", "theek"])
def test_a_lone_ok_is_checked_once_before_confirming(weak):
    convo = run(talk(weak))
    assert not convo.done and convo.state["stage"] == "verify"
    run(convo.reply_to("Haan ji"))
    assert convo.state["outcome"] == "confirmed"


def test_a_doubtful_yes_is_checked_once_before_confirming():
    convo = run(talk("ok", analyzer=_DoubtfulAnalyzer()))
    assert not convo.done and convo.state["stage"] == "verify" and convo.state["pending"] == "confirmed"
    assert convo.state["reply"].startswith("Just to be sure, shall I confirm")
    run(convo.reply_to("Yes"))
    assert convo.done and convo.state["outcome"] == "confirmed"


def test_no_to_the_check_does_not_confirm():
    convo = run(talk("ok", "No", analyzer=_DoubtfulAnalyzer()))
    assert not convo.done and convo.state["stage"] == "clarify_no"


def test_a_doubtful_cancel_is_checked_and_no_keeps_the_order():
    convo = run(talk("cancel", analyzer=_DoubtfulAnalyzer()))
    assert convo.state["stage"] == "verify" and convo.state["pending"] == "cancelled"
    run(convo.reply_to("No"))
    assert not convo.done and convo.state["stage"] == "confirm_order"


@pytest.mark.parametrize("no", ["No, cancel it.", "I don't want it anymore", "Nahi cancel", "nahi chahiye", "کینسل کر دیں"])
def test_explicit_cancel(no):
    assert run(talk(no)).state["outcome"] == "cancelled"


def test_a_bare_no_asks_whether_to_cancel_or_change_the_address():
    convo = run(talk("No"))
    assert not convo.done and convo.state["stage"] == "clarify_no"
    assert convo.state["reply"] == "No problem. Would you like to cancel the order, or change the delivery address?"
    run(convo.reply_to("Cancel it"))
    assert convo.state["outcome"] == "cancelled"


def test_a_bare_no_then_address_change():
    convo = run(talk("No", "The address", "House 99, Street 1, Clifton Block 5", "Yes"))
    assert convo.state["outcome"] == "confirmed"
    assert convo.state["new_address"] == "House 99, Street 1, Clifton Block 5"


def test_address_change_is_read_back_then_confirmed_without_asking_again():
    convo = run(talk("Address change karna hai", "House 99, Street 1, Clifton Block 5", "Yes"))
    lines = agent_lines(convo)
    assert lines[2] == "I've noted your new address as House 99, Street 1, Clifton Block 5. Is that correct?"
    assert convo.state["outcome"] == "confirmed" and len(lines) == 4


def test_no_to_a_read_back_address_asks_again_instead_of_cancelling():
    convo = run(talk("Change my address", "House 9 Street 2", "No"))
    assert not convo.done and convo.state["stage"] == "collect_address"


def test_callback_and_wrong_number_are_checked_before_hanging_up():
    convo = run(talk("abhi busy hoon baad mein call karein"))
    assert not convo.done and convo.state["pending"] == "callback"
    run(convo.reply_to("Haan ji"))
    assert convo.state["outcome"] == "callback"

    convo = run(talk("wrong number hai"))
    assert not convo.done and convo.state["pending"] == "wrong_number"
    run(convo.reply_to("wrong number hai"))
    assert convo.state["outcome"] == "wrong_number"


def test_no_to_call_back_later_carries_on_with_the_order():
    convo = run(talk("abhi busy hoon baad mein call karein", "Nahi"))
    assert not convo.done and convo.state["stage"] == "confirm_order"
    run(convo.reply_to("Haan confirm kar dein"))
    assert convo.state["outcome"] == "confirmed"


def test_three_unclear_replies_end_the_call():
    convo = run(talk("…"))
    assert not convo.done and convo.state["unclear_count"] == 1
    run(convo.reply_to("…"))
    assert not convo.done and convo.state["unclear_count"] == 2
    run(convo.reply_to("…"))
    assert convo.done and convo.state["outcome"] == "unreachable"


def test_hold_waits_without_counting_as_unclear():
    convo = run(talk("Wait, one second."))
    assert not convo.done and convo.state["reply"] == "Sure, I'm listening."
    assert convo.state["unclear_count"] == 0
    run(convo.reply_to("Yes, confirm it"))
    assert convo.state["outcome"] == "confirmed"


def test_question_is_answered_in_the_call_language_and_asked_again():
    convo = run(talk("When will it arrive?"))
    assert "two to five working days" in convo.state["reply"] and convo.state["reply"].endswith("yes or no?")
    urdu = run(talk("delivery kab tak hogi?", lang="ur"))
    assert "دن" in urdu.state["reply"] and "کنفرم" in urdu.state["reply"]


# ------------------------------------------------- issue 5: English and Urdu in one call


def test_agent_switches_to_the_customers_language_mid_call():
    convo = run(talk())
    run(convo.reply_to("delivery kab tak hogi?", lang="ur"))
    assert "دن" in convo.state["reply"]  # answered in Urdu
    run(convo.reply_to("جی ہاں کر دیں"))
    assert convo.state["reply"].startswith("آپ کا آرڈر کنفرم ہو گیا ہے")


def test_urdu_lines_match_the_voice_gender():
    female = run(Conversation(ORDER, "Noor Lifestyle", RuleAnalyzer(), lang="ur", gender="female").start())
    assert "بات کر رہی ہوں" in female


def test_language_is_passed_to_the_llm():
    analyzer = ScriptedAnalyzer(TurnAnalysis(intent="confirm"))
    run(talk("yes", analyzer=analyzer, lang="ur"))
    assert analyzer.seen[0]["lang"] == "ur"


def test_llm_new_address_is_used():
    analyzer = ScriptedAnalyzer(
        TurnAnalysis(intent="change_address", new_address="Flat 3, Bahria Town Phase 4"),
        TurnAnalysis(intent="confirm"),
    )
    convo = run(talk("mera ghar badal gaya hai, Flat 3 Bahria Town Phase 4", "theek hai", analyzer=analyzer))
    assert convo.state["outcome"] == "confirmed" and convo.state["new_address"] == "Flat 3, Bahria Town Phase 4"
    assert analyzer.seen[1]["stage"] == "confirm_address"
    assert "Bahria" in analyzer.seen[1]["last_agent_line"]


def test_address_whitespace_is_tidied_when_read_back():
    assert for_language("en").read_back_new_address("main road\nzafar colony .") == (
        "I've noted your new address as main road zafar colony. Is that correct?"
    )


# ------------------------------------------------- contact number: not changed on the call


def test_phone_change_is_pointed_to_the_website_and_the_call_goes_on():
    convo = run(talk("Change my phone number please"))
    assert not convo.done and convo.state["stage"] == "confirm_order"
    assert convo.state["reply"] == (
        "I'm not able to change the phone number on this call. To update it, please use the Contact us section "
        "on our website. Shall I confirm your order, yes or no?"
    )
    run(convo.reply_to("Okay ji"))
    assert convo.state["outcome"] == "confirmed" and "new_phone" not in convo.state


def test_yes_plus_phone_change_confirms_after_the_redirect():
    convo = run(talk("Yes, but please update my contact number"))
    assert convo.state["outcome"] == "confirmed"
    assert convo.state["reply"].startswith("I'm not able to change the phone number on this call.")
    assert len(agent_lines(convo)) == 2


def test_urdu_phone_redirect():
    convo = run(talk("میرا نمبر بدل دیں", lang="ur"))
    assert "ویب سائٹ" in convo.state["reply"] and not convo.done


# ------------------------------------------------- greeting extras


def test_recorded_line_and_returning_customer_greeting():
    from dataclasses import replace

    regular = replace(ORDER, previous_confirmed=2)
    line = run(Conversation(regular, "Noor Lifestyle", RuleAnalyzer(), recorded=True).start())
    assert line.split(PAUSE)[:2] == ["Hi Ahmed, this is Noor Lifestyle on a recorded line.", "Thanks for shopping with us again!"]
    urdu = run(Conversation(regular, "Noor Lifestyle", RuleAnalyzer(), lang="ur", recorded=True).start())
    assert "یہ کال ریکارڈ ہو رہی ہے" in urdu and "دوبارہ خریداری کا بہت شکریہ" in urdu


def test_first_time_customer_gets_no_welcome_back():
    assert "again" not in run(Conversation(ORDER, "Noor Lifestyle", RuleAnalyzer()).start())
