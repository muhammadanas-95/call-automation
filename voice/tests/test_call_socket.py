"""End-to-end WebSocket call with fake STT / TTS / Laravel (no network, no model download)."""

import json
import time

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.agent.analyzer import RuleAnalyzer
from app.config import Settings
from app.main import app
from app.orvello import OrderInfo, OrderItem
from app.security import sign_call_token

SECRET = "test-secret"


class FakeSTT:
    name = "fake-stt"
    ready = True

    def __init__(self, *texts: str):
        self.texts = list(texts)

    async def transcribe(self, pcm: bytes) -> str:
        return self.texts.pop(0)


class FakeTTS:
    async def stream(self, text: str):
        yield b"\x00\x01" * 800
        yield b"\x02\x03" * 800

    async def aclose(self):
        pass


class FakeOrvello:
    def __init__(self):
        self.status_calls: list[tuple] = []
        self.events: list[tuple] = []
        self.calls: list[dict] = []

    async def get_order(self, order_id: int):
        if order_id != 7:
            return None
        return OrderInfo(7, "NR-10247", "Sana Iqbal", "+923337654321", "Islamabad",
                         "House 7, Street 12, F-10/2", 12999, "pending", [OrderItem("Woven Leather Tote", 1, 6499)])

    async def set_status(self, order_id, status, reason, address=None, phone=None):
        self.status_calls.append((order_id, status, reason, address, phone))

    async def log_event(self, order_id, type_, message, meta=None):
        self.events.append((type_, message, meta))

    async def save_call(self, order_id, **call):
        self.calls.append({"order_id": order_id, **call})

    async def aclose(self):
        pass


class FakeServices:
    def __init__(self, stt, tts=FakeTTS()):
        self.settings = Settings(call_token_secret=SECRET, _env_file=None)
        self.stt = stt
        self.tts = tts
        self.analyzer = RuleAnalyzer()
        self.orvello = FakeOrvello()

    async def aclose(self):
        pass


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("WHISPER_PRELOAD", "false")
    with TestClient(app) as c:
        yield c


def receive_until(ws, wanted: str, limit=50):
    """Reads messages until a JSON message of type `wanted`; returns (that message, all JSON seen, audio bytes)."""
    seen, audio = [], 0
    for _ in range(limit):
        msg = ws.receive()
        if msg.get("bytes") is not None:
            audio += len(msg["bytes"])
            continue
        data = json.loads(msg["text"])
        seen.append(data)
        if data["type"] == wanted:
            return data, seen, audio
    raise AssertionError(f"never got {wanted}: {seen}")


def speak(ws, seconds=0.5):
    ws.send_bytes(b"\x10\x00" * int(16000 * seconds))
    ws.send_text(json.dumps({"type": "end_of_speech"}))


def test_full_confirmation_call(client):
    services = FakeServices(FakeSTT("Yes, thank you"))
    app.state.services = services
    token = sign_call_token(7, SECRET)

    with client.websocket_connect(f"/ws/call?token={token}") as ws:
        ready, _, _ = receive_until(ws, "ready")
        assert ready["modes"] == {"llm": "rules", "tts": True, "stt": "fake-stt", "stt_ready": True}

        _, seen, audio = receive_until(ws, "audio_end")
        greeting = next(m for m in seen if m["type"] == "transcript")
        assert greeting["role"] == "agent" and "Sana" in greeting["text"] and "F-10/2" in greeting["text"]
        # 4 short sentences (2 fake TTS chunks each) with 0.35 s of silence between them
        assert audio == 4 * 3200 + 3 * int(16000 * 0.35) * 2
        assert "‖" not in greeting["text"]
        receive_until(ws, "state")  # listening

        speak(ws)  # one yes is enough: the greeting already read the address
        outcome, seen, _ = receive_until(ws, "outcome")
        texts = [(m["role"], m["text"]) for m in seen if m["type"] == "transcript"]
        assert texts[0] == ("customer", "Yes, thank you")
        analysis = next(m for m in seen if m["type"] == "analysis")
        assert analysis == {"type": "analysis", "intent": "confirm", "stage": "done", "language": "en"}
        assert outcome == {"type": "outcome", "outcome": "confirmed", "saved": True}

    orvello = services.orvello
    assert orvello.status_calls[0][:2] == (7, "confirmed")
    assert [e[0] for e in orvello.events] == ["call:started"]
    call = orvello.calls[0]
    assert call["outcome"] == "confirmed" and call["language"] == "en"
    assert [t["role"] for t in call["transcript"]] == ["agent", "customer", "agent"]
    assert call["transcript"][0]["text"].startswith("Hi Sana, this is Noor Lifestyle on a recorded line.")

    # Stereo recording: customer (mic frames) on the left, agent (TTS) on the right.
    import io, wave
    import numpy as np
    with wave.open(io.BytesIO(call["recording"])) as w:
        assert (w.getnchannels(), w.getframerate()) == (2, 16000)
        frames = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2)
    assert (frames[:, 0] == 0x10).sum() >= 8000          # the customer's 0.5 s of audio
    assert (frames[:, 1] == 0x0100).sum() > 0             # the fake TTS bytes 00 01 as int16


class LanguageSTT(FakeSTT):
    """Like the real STT: the transcript carries the language it was spoken in."""

    async def transcribe(self, pcm: bytes) -> str:
        from app.stt import Heard

        text, lang = self.texts.pop(0)
        return Heard(text, lang)


def test_agent_answers_in_the_language_the_customer_speaks(client):
    # The second reply is heard as English ("Okay, confirm it"): a short English bit must not flip the call back.
    services = FakeServices(LanguageSTT(("ڈیلیوری کب تک ہوگی؟", "ur"), ("Okay, confirm it", "en")))
    app.state.services = services

    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        receive_until(ws, "audio_end")
        receive_until(ws, "state")
        speak(ws)
        _, seen, _ = receive_until(ws, "metrics")
        reply = [m["text"] for m in seen if m["type"] == "transcript" and m["role"] == "agent"][0]
        assert "دن" in reply  # answered in Urdu although the call opened in English
        speak(ws)
        outcome, seen, _ = receive_until(ws, "outcome")
        assert outcome["outcome"] == "confirmed"
        goodbye = [m["text"] for m in seen if m["type"] == "transcript" and m["role"] == "agent"][-1]
        assert goodbye.startswith("آپ کا آرڈر کنفرم ہو گیا ہے")


def test_text_only_mode_and_cancel(client):
    services = FakeServices(FakeSTT("nahi chahiye"), tts=None)
    app.state.services = services

    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        ready, _, _ = receive_until(ws, "ready")
        assert ready["modes"]["tts"] is False
        receive_until(ws, "transcript")
        receive_until(ws, "state")  # speaking
        receive_until(ws, "state")  # listening
        speak(ws)
        outcome, _, _ = receive_until(ws, "outcome")
        assert outcome["outcome"] == "cancelled"

    assert services.orvello.status_calls[0][1] == "cancelled"


def test_hangup_without_decision_logs_but_does_not_change_status(client):
    services = FakeServices(FakeSTT())
    app.state.services = services

    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        receive_until(ws, "audio_end")
        ws.send_text(json.dumps({"type": "hangup"}))
        receive_until(ws, "state")

    time.sleep(0.1)
    assert services.orvello.status_calls == []
    assert services.orvello.calls[0]["outcome"] is None  # Laravel logs "without a decision" and schedules a retry


class RecordingRefusingOrvello(FakeOrvello):
    """Like Laravel when the upload is over PHP's limit: the call is refused while it carries a recording."""

    async def save_call(self, order_id, **call):
        if call.get("recording"):
            raise RuntimeError("422 Unprocessable Content")
        await super().save_call(order_id, **call)


def test_call_is_saved_without_the_recording_when_the_recording_is_refused(client):
    services = FakeServices(FakeSTT("Yes, thank you"))
    services.orvello = RecordingRefusingOrvello()
    app.state.services = services

    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        receive_until(ws, "audio_end")
        receive_until(ws, "state")
        speak(ws)
        receive_until(ws, "outcome")

    time.sleep(0.1)
    call = services.orvello.calls[0]
    assert call["recording"] is None
    assert call["outcome"] == "confirmed"
    assert [t["role"] for t in call["transcript"]] == ["agent", "customer", "agent"]
    assert call["transcript"][1]["text"] == "Yes, thank you"


@pytest.mark.parametrize("token", ["", "garbage", "eyJvcmRlcl9pZCI6N30.bad"])
def test_rejects_bad_tokens(client, token):
    app.state.services = FakeServices(FakeSTT())
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws/call?token={token}") as ws:
            ws.receive()


def test_rejects_foreign_origin(client):
    app.state.services = FakeServices(FakeSTT())
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            f"/ws/call?token={sign_call_token(7, SECRET)}", headers={"origin": "https://evil.example"}
        ) as ws:
            ws.receive()


def test_expired_token(client):
    app.state.services = FakeServices(FakeSTT())
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET, ttl_seconds=-5)}") as ws:
            ws.receive()


class SlowSTT(FakeSTT):
    """Takes a moment, like the real one, and records how much audio each call got."""

    def __init__(self, *texts: str):
        super().__init__(*texts)
        self.lengths: list[int] = []

    async def transcribe(self, pcm: bytes) -> str:
        import asyncio

        self.lengths.append(len(pcm))
        text = self.texts.pop(0) if self.texts else ""
        await asyncio.sleep(0.3)
        return text


def test_customer_resuming_after_a_pause_is_heard_as_one_reply(client):
    stt = SlowSTT("ignored first half", "yes please confirm it")
    services = FakeServices(stt)
    app.state.services = services

    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        ready, _, _ = receive_until(ws, "ready")
        assert ready["language"] == "en"
        receive_until(ws, "audio_end")
        receive_until(ws, "state")  # listening

        part = b"\x10\x00" * 8000  # 0.5 s
        ws.send_bytes(part)
        ws.send_text(json.dumps({"type": "end_of_speech"}))
        time.sleep(0.1)  # agent is still thinking about the first half…
        ws.send_text(json.dumps({"type": "speech_start"}))  # …when the customer carries on
        ws.send_bytes(part)
        ws.send_text(json.dumps({"type": "end_of_speech"}))

        _, seen, _ = receive_until(ws, "metrics")
        customer = [m["text"] for m in seen if m["type"] == "transcript" and m["role"] == "customer"]
        assert customer == ["yes please confirm it"]  # the abandoned half never reached the transcript
        ws.send_text(json.dumps({"type": "hangup"}))

    assert stt.lengths == [len(part), 2 * len(part)]  # second pass heard both halves together
