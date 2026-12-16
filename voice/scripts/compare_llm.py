"""Compares the LLM providers on real customer replies: time per turn and the intent each one gives.

Run from voice/:  .venv\Scripts\python scripts\compare_llm.py
Uses the keys in voice/.env (never printed)."""

import asyncio
import statistics
import sys
import time

sys.path.insert(0, ".")
from app.agent.analyzer import LLMAnalyzer, groq_llm, openai_llm  # noqa: E402
from app.config import Settings  # noqa: E402
from tests.test_conversation import ORDER  # noqa: E402

ASK = "Shall I confirm your order?"
CASES = [  # (stage, agent line, customer reply, language, expected intent)
    ("confirm_order", ASK, "Yes please, confirm it.", "en", "confirm"),
    ("confirm_order", ASK, "haan ji kar dein confirm", "en", "confirm"),
    ("confirm_order", ASK, "جی ہاں، کنفرم کر دیں", "ur", "confirm"),
    ("confirm_order", ASK, "nahi bhai cancel kar do, ghalti se order ho gaya", "en", "cancel"),
    ("confirm_order", ASK, "نہیں مجھے نہیں چاہیے", "ur", "cancel"),
    ("confirm_order", ASK, "You want to be changed my best.", "en", "change_address"),
    ("confirm_order", ASK, "address change karna hai, House 24 Raza Gardens", "en", "change_address"),
    ("confirm_order", ASK, "delivery kab tak hogi?", "en", "question"),
    ("confirm_order", ASK, "Can I return it if I don't like it?", "en", "question"),
    ("confirm_order", ASK, "abhi gaari chala raha hoon, baad mein call karna", "en", "callback_later"),
    ("confirm_order", ASK, "maine koi order nahi kiya, wrong number", "en", "wrong_person"),
    ("confirm_order", ASK, "ek minute ruko", "en", "hold"),
    ("confirm_order", ASK, "hello? kaun bol raha hai?", "en", "off_topic"),
    ("confirm_order", ASK, "aaj mausam bohat garam hai", "en", "off_topic"),
    ("confirm_order", ASK, "mera number change kar do", "en", "change_phone"),
    ("collect_address", "Please tell me your new address.", "How's 24? That's our garden.", "en", "change_address"),
    ("confirm_address", "I've noted your new address as House 24, Raza Gardens. Is that correct?", "No. House 24 Residence?", "en", "change_address"),
    ("clarify_no", "Would you like to cancel the order, or change the delivery address?", "cancel hi kar do", "en", "cancel"),
    ("verify", "Just to be sure, shall I confirm your order? Please say yes or no.", "yes", "en", "confirm"),
    ("confirm_order", ASK, "haan lekin", "en", "hold"),
]


async def run(name, llm):
    a = LLMAnalyzer([(name, llm)], "Noor Lifestyle")
    times, right = [], 0
    for stage, agent, said, lang, want in CASES:
        t = time.perf_counter()
        r = await a.analyze(order=ORDER, stage=stage, last_agent_line=agent, customer_text=said, lang=lang)
        ms = (time.perf_counter() - t) * 1000
        times.append(ms)
        right += r.intent == want
        mark = "OK " if r.intent == want else "XX "
        print(f"  {mark}{ms:6.0f} ms  {r.intent:<15} (want {want:<15}) {said[:45]}")
    print(f"{name}: {right}/{len(CASES)} right, median {statistics.median(times):.0f} ms, "
          f"slowest {max(times):.0f} ms\n")


async def main():
    s = Settings()
    if s.openai_api_key:
        print(f"== OpenAI {s.openai_model} (reasoning {s.openai_reasoning_effort}) ==")
        await run("openai", openai_llm(s.openai_api_key, s.openai_model, s.openai_reasoning_effort))
    if s.groq_api_key:
        print(f"== Groq {s.groq_model} ==")
        await run("groq", groq_llm(s.groq_api_key, s.groq_model))


asyncio.run(main())
