import json

import numpy as np

from app.main import app
from app.session import MAX_UTTERANCE_SECONDS, trim_leading_silence
from app.stt import SAMPLE_RATE
from app.security import sign_call_token
from tests.test_call_socket import SECRET, FakeServices, FakeSTT, client, receive_until  # noqa: F401 (client is a fixture)


def tone(seconds: float, amplitude: float = 0.3) -> bytes:
    t = np.arange(int(SAMPLE_RATE * seconds)) / SAMPLE_RATE
    return (np.sin(2 * np.pi * 220 * t) * amplitude * 32767).astype("<i2").tobytes()


def silence(seconds: float, level: int = 0) -> bytes:
    return np.full(int(SAMPLE_RATE * seconds), level, dtype="<i2").tobytes()


def seconds(pcm: bytes) -> float:
    return len(pcm) / 2 / SAMPLE_RATE


def test_quiet_lead_in_is_dropped_but_the_first_word_is_kept():
    out = trim_leading_silence(silence(15, level=40) + tone(1.5))
    assert abs(seconds(out) - 1.8) < 0.05  # the reply plus 0.3 s before it


def test_speech_from_the_start_is_untouched():
    pcm = tone(2) + silence(1) + tone(1)
    assert trim_leading_silence(pcm) == pcm


def test_all_quiet_audio_is_left_for_stt_to_judge():
    pcm = silence(2, level=20)
    assert trim_leading_silence(pcm) == pcm


class RecordingSTT(FakeSTT):
    def __init__(self, *texts):
        super().__init__(*texts)
        self.heard: list[float] = []

    async def transcribe(self, pcm: bytes) -> str:
        self.heard.append(seconds(pcm))
        return await super().transcribe(pcm)


def test_reply_after_a_long_greeting_reaches_stt_without_the_wait(client):
    # The browser plays a long greeting after the server has sent it: 25 s of quiet mic, then the reply.
    stt = RecordingSTT("Yes, confirm it")
    services = FakeServices(stt)
    app.state.services = services
    with client.websocket_connect(f"/ws/call?token={sign_call_token(7, SECRET)}") as ws:
        receive_until(ws, "audio_end")
        receive_until(ws, "state")  # listening
        for _ in range(25):
            ws.send_bytes(silence(1, level=30))
        ws.send_bytes(tone(1.2))
        ws.send_text(json.dumps({"type": "end_of_speech"}))
        receive_until(ws, "outcome")

    assert len(stt.heard) == 1
    assert 1.2 <= stt.heard[0] <= 1.6  # the reply itself, not 20 s of waiting
    assert stt.heard[0] < MAX_UTTERANCE_SECONDS
    assert services.orvello.status_calls[0][1] == "confirmed"
