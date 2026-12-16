"""Compare Groq models as the conversation brain: accuracy on sample replies + latency.

    python scripts/bench_llm.py openai/gpt-oss-20b,openai/gpt-oss-120b
"""

import asyncio
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.agent.analyzer import GroqAnalyzer  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.orvello import OrderInfo, OrderItem  # noqa: E402

ORDER = OrderInfo(1, "NR-10241", "Ali Hassan", "+923001234567", "Sargodha", "Main road, Zafar Colony",
                  4499, "pending", [OrderItem("Pulse S8 Smartwatch", 1, 4499)])

CASES = [
    ("confirm_order", "جی ہاں کر دیں", "confirm"),
    ("confirm_order", "haan ji bhej dein", "confirm"),
    ("confirm_order", "نہیں مجھے نہیں چاہیے", "cancel"),
    ("confirm_order", "galti se order ho gaya tha cancel kar dein", "cancel"),
    ("confirm_order", "ابھی میں ڈرائیو کر رہا ہوں بعد میں کال کریں", "callback_later"),
    ("confirm_order", "میں نے تو کوئی آرڈر نہیں کیا", "wrong_person"),
    ("confirm_order", "ڈیلیوری کتنے دن میں ہو گی؟", "question"),
    ("confirm_address", "نہیں، اب میں لاہور شفٹ ہو گیا ہوں، گھر نمبر بارہ ماڈل ٹاؤن", "change_address"),
    ("confirm_address", "جی بالکل صحیح ہے", "confirm"),
    ("confirm_order", "ہیلو ہیلو آواز نہیں آ رہی", "unclear"),
]


async def bench(model: str) -> None:
    s = get_settings()
    analyzer = GroqAnalyzer(s.groq_api_key, model, s.store_name)
    times, correct = [], 0
    for stage, text, expected in CASES:
        t = time.perf_counter()
        try:
            a = await analyzer.analyze(order=ORDER, stage=stage, last_agent_line="", customer_text=text)
            got = a.intent
            extra = f" address={a.new_address!r}" if a.new_address else (f" answer={a.answer!r}" if a.answer else "")
        except Exception as exc:  # noqa: BLE001
            got, extra = f"ERROR {type(exc).__name__}: {str(exc)[:120]}", ""
        ms = (time.perf_counter() - t) * 1000
        times.append(ms)
        ok = got == expected
        correct += ok
        print(f"  {'✓' if ok else '✗'} {ms:6.0f} ms  {expected:15} got {got}{extra}")
    print(f"{model}: {correct}/{len(CASES)} correct · median {statistics.median(times):.0f} ms\n")


async def main() -> None:
    for model in sys.argv[1].split(","):
        print(model)
        await bench(model)


if __name__ == "__main__":
    asyncio.run(main())
