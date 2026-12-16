"""The LLM chain: main LLM first, backup on failure, keyword rules last."""

import asyncio

from app.agent.analyzer import LLMAnalyzer, TurnAnalysis
from app.config import Settings
from tests.test_conversation import ORDER


class FakeLLM:
    def __init__(self, result=None, fail=False):
        self.result, self.fail, self.calls = result, fail, 0

    async def ainvoke(self, messages):
        self.calls += 1
        if self.fail:
            raise TimeoutError("slow")
        return self.result


def analyze(analyzer, text="yes please confirm"):
    return asyncio.run(analyzer.analyze(
        order=ORDER, stage="confirm_order", last_agent_line="Shall I confirm?", customer_text=text
    ))


def test_main_llm_answers():
    main, backup = FakeLLM(TurnAnalysis(intent="confirm")), FakeLLM(TurnAnalysis(intent="cancel"))
    a = LLMAnalyzer([("openai:gpt-6-luna", main), ("groq", backup)], "Noor")
    assert a.name == "openai:gpt-6-luna"
    assert analyze(a).intent == "confirm"
    assert backup.calls == 0


def test_backup_when_main_fails():
    main, backup = FakeLLM(fail=True), FakeLLM(TurnAnalysis(intent="cancel"))
    a = LLMAnalyzer([("openai", main), ("groq", backup)], "Noor")
    assert analyze(a, "nahi cancel kar do").intent == "cancel"
    assert main.calls == 1 and backup.calls == 1


def test_keywords_when_all_fail():
    a = LLMAnalyzer([("openai", FakeLLM(fail=True)), ("groq", FakeLLM(fail=True))], "Noor")
    assert analyze(a, "haan ji confirm kar dein").intent == "confirm"


def test_single_llm_gets_a_retry():
    only = FakeLLM(fail=True)
    a = LLMAnalyzer([("openai", only)], "Noor")
    analyze(a)
    assert only.calls == 2


def test_filler_skips_llm():
    main = FakeLLM(TurnAnalysis(intent="confirm"))
    a = LLMAnalyzer([("openai", main)], "Noor")
    assert analyze(a, "hmm").intent == "filler"
    assert main.calls == 0


def test_provider_order():
    both = dict(openai_api_key="x", groq_api_key="y", _env_file=None)
    assert Settings(**both).llm_order == ["openai", "groq"]
    assert Settings(llm_provider="groq", **both).llm_order == ["groq", "openai"]
    assert Settings(groq_api_key="y", _env_file=None).llm_order == ["groq"]
    assert Settings(_env_file=None).llm_order == []
