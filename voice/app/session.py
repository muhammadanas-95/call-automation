"""One browser call: WebSocket in, audio + transcript out.

Wire protocol
-------------
Browser → server
  binary                       PCM16 little-endian, 16 kHz, mono (≈20 ms frames)
  {"type": "speech_start"}     client-side VAD heard the customer start (or resume) talking
  {"type": "end_of_speech"}    client-side VAD detected the customer stopped talking
  {"type": "interrupt"}        customer talked over the agent (barge-in)
  {"type": "hangup"}

Server → browser
  {"type": "ready", "language": "en|ur", "order": {...}, "modes": {"llm": .., "tts": .., "stt": .., "stt_ready": ..}}
  {"type": "state", "state": "listening|thinking|speaking|ended"}
  {"type": "transcript", "role": "agent|customer", "text": "..."}
  {"type": "analysis", "intent": "confirm|cancel|…", "stage": "<next step>", "language": "en|ur"}   after each customer reply
  {"type": "audio_start", "sampleRate": 16000}   then binary PCM16 chunks, then
  {"type": "audio_end"}
  {"type": "metrics", "stt_ms": .., "llm_ms": .., "tts_first_audio_ms": ..}
  {"type": "outcome", "outcome": "confirmed|cancelled|callback|wrong_number|unreachable", "saved": bool}
  {"type": "error", "message": "..."}
"""

import asyncio
from datetime import datetime, timezone
import contextlib
import json
import logging
import time
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
import numpy as np

from .agent.analyzer import Analyzer
from .agent.graph import Conversation
from .agent.script import PAUSE, plain
from .orvello import OrderInfo, OrvelloClient
from .recorder import CallRecorder
from .stt import SAMPLE_RATE, SpeechToText, STTUnavailable
from .tts import ElevenLabsTTS, TTSError

log = logging.getLogger("orvello.call")

MAX_UTTERANCE_SECONDS = 20
KEEP_BEFORE_SPEECH_SECONDS = 0.3


def trim_leading_silence(pcm: bytes) -> bytes:
    """Drops the quiet stretch before the customer starts talking, keeping 0.3 s so the first word is whole.

    The server starts listening as soon as it has *sent* the agent's audio, while the browser may still be
    playing it for many seconds. That wait (silence, or echo of the agent) used to reach Whisper together with
    the reply, and a long quiet lead-in makes Whisper mishear a short Urdu answer ("مجھے" for a whole question).
    """
    samples = np.frombuffer(pcm, dtype="<i2")
    frame = SAMPLE_RATE // 50  # 20 ms
    n = len(samples) // frame
    if n == 0:
        return pcm
    rms = np.sqrt(np.mean((samples[: n * frame].astype(np.float32) / 32768.0).reshape(n, frame) ** 2, axis=1))
    # "Voice" = at least a fifth of the loudest frame and above a floor, so faint hiss isn't mistaken for it.
    voiced = np.nonzero(rms >= max(0.012, 0.2 * float(rms.max())))[0]
    if len(voiced) == 0:
        return pcm  # nothing clearly louder than the rest: let STT judge all of it
    start = max(0, int(voiced[0]) * frame - int(KEEP_BEFORE_SPEECH_SECONDS * SAMPLE_RATE))
    return pcm[start * 2:]
MAX_CALL_SECONDS = 15 * 60  # under the recorder's 20-minute cap
PAUSE_SECONDS = 0.35


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(timespec="seconds")


def _silence(seconds: float) -> bytes:
    return bytes(int(SAMPLE_RATE * seconds) * 2)  # PCM16 zeros


OUTCOME_LABEL = {
    "confirmed": "confirmed the order",
    "cancelled": "cancelled the order",
    "callback": "asked to be called back later",
    "wrong_number": "said it was a wrong number",
    "unreachable": "could not be understood",
}


class CallSession:
    def __init__(
        self,
        ws: WebSocket,
        order: OrderInfo,
        *,
        stt: SpeechToText,
        tts: ElevenLabsTTS | None,
        analyzer: Analyzer,
        orvello: OrvelloClient,
        store: str,
        lang: str = "en",
        gender: str = "male",
        follow_language: bool = True,
        record: bool = True,
    ):
        self.ws = ws
        self.order = order
        self.stt = stt
        self.tts = tts
        self.orvello = orvello
        self.lang = lang
        self.follow_language = follow_language  # answer in whatever language the customer speaks
        self.recorder = CallRecorder() if record else None
        self.conversation = Conversation(order, store, analyzer, lang=lang, gender=gender, recorded=record)
        self.analyzer_name = analyzer.name
        self.audio = bytearray()
        self.speaking: asyncio.Task | None = None
        self.turn: asyncio.Task | None = None
        self.listening = False      # capture customer audio?
        self.pending_eos = False    # end_of_speech arrived while a turn was still finishing
        self.interrupted = False
        self.turn_pcm = b""         # audio of the turn being processed (restored if the customer keeps talking)
        self.committed = False      # True once the agent's reply for this turn started
        self.saving: asyncio.Task | None = None  # saving the call's outcome to Laravel
        self.closed = asyncio.Event()
        self.started_at = time.time()

    # ------------------------------------------------------------------ helpers
    async def send(self, payload: dict[str, Any]) -> None:
        await self.ws.send_text(json.dumps(payload, ensure_ascii=False))

    async def set_state(self, state: str) -> None:
        await self.send({"type": "state", "state": state})

    async def _speak(self, text: str) -> int | None:
        """Streams TTS audio; returns ms until the first audio chunk (None in text-only mode)."""
        if not self.tts:
            return None
        started = time.perf_counter()
        first: int | None = None
        await self.send({"type": "audio_start", "sampleRate": ElevenLabsTTS.SAMPLE_RATE})
        if self.recorder:
            self.recorder.agent_start()
        parts = [part.strip() for part in text.split(PAUSE) if part.strip()]
        try:
            for i, part in enumerate(parts):
                if i:  # a short breath between sentences, so the customer can cut in
                    await self._send_audio(_silence(PAUSE_SECONDS))
                async for chunk in self.tts.stream(part):
                    if first is None:
                        first = int((time.perf_counter() - started) * 1000)
                    await self._send_audio(chunk)
        except TTSError as exc:
            log.warning("TTS failed: %s", exc)
            await self.send({"type": "error", "message": f"Voice output failed: {exc}"})
        finally:
            await self.send({"type": "audio_end"})
        return first

    async def say(self, text: str, metrics: dict[str, Any] | None = None) -> None:
        self.listening = False  # from here on the mic mostly hears the agent (echo)
        await self.send({"type": "transcript", "role": "agent", "text": plain(text)})
        await self.set_state("speaking")
        self.speaking = asyncio.create_task(self._speak(text))
        try:
            first_audio = await self.speaking
        except asyncio.CancelledError:
            first_audio = None
        finally:
            self.speaking = None
        if metrics is not None:
            await self.send({"type": "metrics", **metrics, "tts_first_audio_ms": first_audio})

    async def _send_audio(self, pcm: bytes) -> None:
        await self.ws.send_bytes(pcm)
        if self.recorder:
            self.recorder.agent(pcm)

    def interrupt(self) -> None:
        if self.recorder:
            self.recorder.agent_interrupted()
        if self.speaking and not self.speaking.done():
            self.speaking.cancel()

    @property
    def busy(self) -> bool:
        return self.turn is not None and not self.turn.done()

    # --------------------------------------------------------------- lifecycle
    async def run(self) -> None:
        await self.send(
            {
                "type": "ready",
                "language": self.lang,
                "order": {"number": self.order.order_number, "customer": self.order.customer_name},
                "modes": {
                    "llm": self.analyzer_name,
                    "tts": self.tts is not None,
                    "stt": getattr(self.stt, "name", "stt"),
                    "stt_ready": self.stt.ready,
                },
            }
        )
        await self._log("call:started", f"AI confirmation call started ({self.analyzer_name} brain)")

        # The receive loop runs alongside turns so the customer can talk over the agent.
        self.turn = asyncio.create_task(self._greet())
        receiver = asyncio.create_task(self._receive_loop())
        closer = asyncio.create_task(self.closed.wait())
        try:
            # The timeout ends a call that never finishes (silent line, forgotten tab) instead of
            # holding the socket, the mic stream and the recording buffer open forever.
            await asyncio.wait({receiver, closer}, return_when=asyncio.FIRST_COMPLETED, timeout=MAX_CALL_SECONDS)
        finally:
            for task in (receiver, closer):
                task.cancel()
            if self.busy and not self.closed.is_set():
                self.turn.cancel()  # customer hung up mid-turn
            with contextlib.suppress(asyncio.CancelledError, Exception):
                if self.turn:
                    await self.turn
            await self._finish()

    async def _receive_loop(self) -> None:
        try:
            while True:
                message = await self.ws.receive()
                if message.get("type") == "websocket.disconnect":
                    return
                if (data := message.get("bytes")) is not None:
                    if self.recorder:
                        self.recorder.customer(data)
                    if self.listening:
                        self.audio.extend(data)
                        # Keep the newest 20 s: while the browser still plays a long greeting the buffer fills
                        # with silence, and refusing new audio then would drop the customer's actual reply.
                        if (excess := len(self.audio) - MAX_UTTERANCE_SECONDS * SAMPLE_RATE * 2) > 0:
                            del self.audio[:excess]
                    continue
                try:
                    control = json.loads(message.get("text") or "{}")
                except json.JSONDecodeError:
                    continue  # a malformed control frame must not end the call
                kind = control.get("type") if isinstance(control, dict) else None
                if kind == "interrupt":
                    self.interrupted = True
                    self.interrupt()
                    self.audio.clear()
                    self.listening = True
                    await self.set_state("listening")
                elif kind == "speech_start":
                    await self._customer_resumed()
                elif kind == "end_of_speech":
                    if self.busy:
                        self.pending_eos = True
                    else:
                        self.turn = asyncio.create_task(self._handle_turn())
                elif kind == "hangup":
                    return
        except WebSocketDisconnect:
            return

    async def _customer_resumed(self) -> None:
        """The customer kept talking after a pause: drop the half-made reply and keep listening,
        so the agent answers the whole thing instead of the first half."""
        if not self.busy or self.committed or not self.turn_pcm:
            return
        self.turn.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await self.turn
        self.audio = bytearray(self.turn_pcm) + self.audio
        self.turn_pcm = b""
        self.pending_eos = False
        self.listening = True
        await self.set_state("listening")

    async def _greet(self) -> None:
        await self.say(await self.conversation.start())
        await self._after_turn()

    async def _after_turn(self) -> None:
        if self.conversation.done:
            self.closed.set()
            return
        if not self.interrupted:
            self.audio.clear()  # anything captured while the agent talked is echo, not the customer
        self.interrupted = False
        self.listening = True
        await self.set_state("listening")
        if self.pending_eos:
            self.pending_eos = False
            self.turn = asyncio.create_task(self._handle_turn())

    async def _handle_turn(self) -> None:
        pcm, self.audio = trim_leading_silence(bytes(self.audio)), bytearray()
        if len(pcm) < SAMPLE_RATE // 4 * 2:  # under 250 ms: a cough, not a reply
            return
        # Keep capturing while we think: if the customer resumes, _customer_resumed() merges both parts.
        self.turn_pcm, self.committed = pcm, False
        try:
            await self.set_state("thinking")
            t0 = time.perf_counter()
            text = await self.stt.transcribe(pcm)
            stt_ms = int((time.perf_counter() - t0) * 1000)
            if text:
                reply = await self.conversation.reply_to(text, lang=self._reply_language(text))
                self.committed, self.turn_pcm = True, b""
                await self.send({"type": "transcript", "role": "customer", "text": text})
                analysis = self.conversation.state.get("analysis")
                await self.send({
                    "type": "analysis",  # what the agent understood, for the dashboard's call panel
                    "intent": analysis.intent if analysis else None,
                    "stage": self.conversation.state.get("stage"),
                    "language": self.conversation.lang,
                })
                if self.conversation.done:  # decided: save it now, don't wait for the goodbye to finish
                    self.saving = asyncio.create_task(self._save_outcome())
                await self.say(reply, {"stt_ms": stt_ms, "llm_ms": self.conversation.state.get("llm_ms")})
        except asyncio.CancelledError:
            raise
        except STTUnavailable as exc:
            await self.send({"type": "error", "message": f"Speech recognition is unavailable: {exc}"})
        except Exception as exc:
            log.exception("Turn failed for order %s", self.order.id)
            await self.send({"type": "error", "message": f"Something went wrong: {type(exc).__name__}"})
        await self._after_turn()

    def _reply_language(self, heard: str) -> str | None:
        """Answer in the customer's language. Urdu speakers sprinkle English ("okay", "confirm kar do" may be
        heard as English), so once the call is in Urdu it only goes back for a full English sentence."""
        detected = getattr(heard, "language", None)
        words = len(heard.split())
        if not self.follow_language or detected is None or detected == self.conversation.lang:
            return None
        if detected == "ur" and words >= 2:
            return "ur"
        if detected == "en" and words >= 4:
            return "en"
        return None

    async def _save_outcome(self) -> None:
        """Saves the decision to Laravel and tells the browser, while the goodbye is still playing."""
        outcome = self.conversation.state.get("outcome")
        if not outcome:
            return
        saved = False
        try:
            if outcome in ("confirmed", "cancelled"):
                new_address = self.conversation.state.get("new_address")
                reason = f"customer {OUTCOME_LABEL[outcome]} on an AI call"
                if new_address:
                    reason += " (new address given)"
                await self.orvello.set_status(self.order.id, outcome, reason, address=new_address)
                saved = True
        except Exception:  # never let bookkeeping crash the socket handler
            log.exception("Failed to save call result for order %s", self.order.id)
        with contextlib.suppress(Exception):
            await self.send({"type": "outcome", "outcome": outcome, "saved": saved})

    async def _finish(self) -> None:
        if self.saving is None:
            self.saving = asyncio.create_task(self._save_outcome())
        with contextlib.suppress(Exception):
            await self.saving

        # Laravel stores the call (transcript + recording), logs it and schedules a retry if it's undecided.
        call = {
            "started_at": _iso(self.started_at),
            "ended_at": _iso(time.time()),
            "outcome": self.conversation.state.get("outcome"),
            "language": self.conversation.lang,
            "transcript": self.conversation.state.get("history", []),
        }
        try:
            recording = await asyncio.to_thread(self.recorder.wav) if self.recorder else None
            try:
                await self.orvello.save_call(self.order.id, **call, recording=recording)
            except Exception:
                if recording is None:
                    raise
                # The recording was refused (too big for the server, bad upload…): what was said matters more,
                # so keep the call and its transcript without the audio.
                log.exception("Could not save the call for order %s with its recording; saving without it", self.order.id)
                await self.orvello.save_call(self.order.id, **call, recording=None)
        except Exception:  # never let bookkeeping crash the socket handler
            log.exception("Could not save the call for order %s", self.order.id)
        with contextlib.suppress(Exception):
            await self.set_state("ended")

    async def _log(self, type_: str, message: str, meta: dict[str, Any] | None = None) -> None:
        try:
            await self.orvello.log_event(self.order.id, type_, message, meta)
        except Exception:
            log.exception("Could not log %s for order %s", type_, self.order.id)
