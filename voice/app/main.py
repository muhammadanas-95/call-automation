"""Orvello voice service — FastAPI + WebSocket.

Run:  uvicorn app.main:app --port 8001
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, status

from .agent.analyzer import Analyzer, LLMAnalyzer, RuleAnalyzer, groq_llm, openai_llm
from .config import Settings, get_settings
from .orvello import OrvelloClient
from .security import InvalidToken, verify_call_token
from .session import CallSession
from .stt import SpeechToText
from .tts import ElevenLabsTTS

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("orvello.voice")


def build_analyzer(settings: Settings) -> Analyzer:
    """Main LLM first (LLM_PROVIDER, default OpenAI when its key is set), the other as backup, then keywords."""
    make = {
        "openai": lambda: (
            f"openai:{settings.openai_model}",
            openai_llm(settings.openai_api_key, settings.openai_model, settings.openai_reasoning_effort),
        ),
        "groq": lambda: (f"groq:{settings.groq_model}", groq_llm(settings.groq_api_key, settings.groq_model)),
    }
    backends = []
    for provider in settings.llm_order:
        try:
            backends.append(make[provider]())
        except Exception as exc:  # e.g. a missing client package: skip that provider, keep the call working
            log.error("Could not set up the %s LLM: %s", provider, exc)
    if not backends:
        return RuleAnalyzer()
    log.info("LLM order: %s → keywords", " → ".join(name for name, _ in backends))
    return LLMAnalyzer(backends, settings.store_name)


class Services:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.stt = SpeechToText(settings)
        self.tts = ElevenLabsTTS(settings) if settings.tts_enabled else None
        self.analyzer: Analyzer = build_analyzer(settings)
        self.orvello = OrvelloClient(settings)

    async def aclose(self) -> None:
        await self.orvello.aclose()
        await self.stt.aclose()
        if self.tts:
            await self.tts.aclose()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    services = Services(settings)
    app.state.services = services
    if not settings.llm_enabled:
        log.warning("No OPENAI_API_KEY / GROQ_API_KEY — using the keyword fallback instead of the LLM")
    if not settings.tts_enabled:
        log.warning("ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID not set — text-only replies")
    if settings.whisper_preload:
        services.stt.preload()
    yield
    await services.aclose()


app = FastAPI(title="Orvello Voice", lifespan=lifespan)


@app.get("/health")
async def health():
    s: Services = app.state.services
    return {
        "ok": True,
        "stt": {"provider": s.stt.name, "ready": s.stt.ready, "local_error": s.stt.error},
        "llm": s.analyzer.name,
        "tts": s.tts is not None,
        "language": s.settings.language,
    }


@app.websocket("/ws/call")
async def call(ws: WebSocket):
    s: Services = app.state.services

    origin = ws.headers.get("origin")
    if origin and origin not in s.settings.origins:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION, reason="origin not allowed")
        return

    try:
        order_id = verify_call_token(ws.query_params.get("token", ""), s.settings.call_token_secret)
    except InvalidToken as exc:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION, reason=str(exc))
        return

    await ws.accept()
    try:
        order = await s.orvello.get_order(order_id)
    except Exception:
        log.exception("Orvello API unreachable")
        order = None
    if order is None:
        await ws.send_json({"type": "error", "message": "Order not found or the Orvello API is unreachable."})
        await ws.close()
        return
    if order.held:
        await ws.send_json({"type": "error", "message": "This order is on hold. Release it on the order page first."})
        await ws.close()
        return

    # The merchant can open the call in Urdu; otherwise the store default. The agent then follows the customer.
    lang = ws.query_params.get("lang")
    lang = lang if lang in ("en", "ur") else s.settings.language
    store = s.settings.store_name_spoken_ur if lang == "ur" else s.settings.store_name

    session = CallSession(ws, order, stt=s.stt, tts=s.tts, analyzer=s.analyzer, orvello=s.orvello,
                          store=store, lang=lang, record=s.settings.record_calls,
                          gender=s.settings.voice_gender, follow_language=s.settings.follow_customer_language)
    await session.run()
    try:
        await ws.close()
    except RuntimeError:
        pass  # already closed by the client
