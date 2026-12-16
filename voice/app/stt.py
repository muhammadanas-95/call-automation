"""Speech to text: faster-whisper (local, no API cost) or Whisper on Groq.

With CUSTOMER_LANGUAGE=auto the language is detected per turn, so a customer can answer in English, Urdu
or Roman Urdu. Whisper sometimes labels Urdu speech as Hindi (Devanagari) or Punjabi; those turns are
transcribed again as Urdu so text stays in Urdu script."""

import asyncio
import io
import logging
import re
import subprocess
import sys
import threading
import wave

import httpx
import numpy as np

from .config import Settings

log = logging.getLogger("orvello.stt")


class STTUnavailable(Exception):
    pass


class Heard(str):
    """A transcript that also remembers which language it was in ("en" / "ur", None if not detected)."""

    language: str | None

    def __new__(cls, text: str, language: str | None = None):
        obj = super().__new__(cls, text)
        obj.language = language
        return obj


# Whisper names languages either by code ("ur") or by name ("urdu").
_LANG = {"en": "en", "english": "en", "ur": "ur", "urdu": "ur"}

# Anything outside Latin, Urdu/Arabic script, digits and punctuation (e.g. Chinese or Devanagari) means
# Whisper guessed the wrong language for a short Urdu reply.
_FOREIGN_SCRIPT = re.compile(r"[^\u0000-\u024F\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u2000-\u206F\s]")


# What Whisper invents for speech it can't make out (often a short Urdu phrase). A lone "thank you" is not
# here because customers really say it; the analyzer treats it as filler, so it never confirms an order.
_HALLUCINATIONS = {"you", "thanks for watching", "thank you for watching", "subscribe", "bye"}

# Whisper's own signal that a segment was not speech: high no-speech probability AND low confidence
# (the same rule Whisper uses to skip silent windows). Phone-line noise otherwise becomes "Thank you." / "شکریہ".
NO_SPEECH_PROB = 0.6
MIN_AVG_LOGPROB = -1.0


def _is_speech(no_speech_prob: float | None, avg_logprob: float | None) -> bool:
    if no_speech_prob is None or avg_logprob is None:
        return True
    return not (no_speech_prob > NO_SPEECH_PROB and avg_logprob < MIN_AVG_LOGPROB)


def _needs_urdu_retry(text: str, detected: str | None) -> bool:
    if not text:
        return False
    invented = detected == "en" and re.sub(r"[^a-z ]", "", text.lower()).strip() in _HALLUCINATIONS
    return detected is None or invented or bool(_FOREIGN_SCRIPT.search(text))

SAMPLE_RATE = 16_000

# Vocabulary hints so Whisper spells the usual replies (and Pakistani place names) right.
PROMPTS = {
    "ur": "جی ہاں، آرڈر کنفرم کر دیں۔ نہیں، کینسل کر دیں۔ میرا نمبر صفر تین سو ایک ہے۔ میرا پتہ ظفر کالونی، سرگودھا",
    "en": (
        "Yes, please confirm my order. No, cancel it. My address is House 12, Street 4, Gulberg, Lahore. "
        "Please change my number, it's 0300 1234567. "
        "DHA, Johar Town, Model Town, Bahria Town, Clifton, Gulshan-e-Iqbal, Saddar, F-10, G-11, "
        "Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Sargodha."
    ),
}


class WhisperSTT:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._model = None
        self._error: str | None = None
        self._lock = threading.Lock()

    def _probe(self) -> None:
        """Loads the model once in a child process first.

        ctranslate2 is native code: if it crashes (e.g. an outdated Visual C++ runtime on Windows)
        it would take the whole voice server down. A crash in the child just marks STT unavailable.
        """
        s = self.settings
        code = (
            "from faster_whisper import WhisperModel; "
            f"WhisperModel({s.whisper_model!r}, device={s.whisper_device!r}, compute_type={s.whisper_compute_type!r})"
        )
        result = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=900)
        if result.returncode != 0:
            hint = (
                " On Windows this usually means the Microsoft Visual C++ Redistributable is outdated — "
                "install the latest from https://aka.ms/vs/17/release/vc_redist.x64.exe"
                if sys.platform == "win32" and result.returncode in (3221225477, -1073741819)
                else ""
            )
            raise STTUnavailable(f"faster-whisper failed to load (exit {result.returncode}).{hint}")

    def _load(self):
        with self._lock:
            if self._model is None:
                if self._error:
                    raise STTUnavailable(self._error)
                try:
                    self._probe()
                except STTUnavailable as exc:
                    self._error = str(exc)
                    log.error("%s", exc)
                    raise
                from faster_whisper import WhisperModel  # heavy import, keep lazy

                log.info("Loading faster-whisper '%s' on %s (%s)…", self.settings.whisper_model,
                         self.settings.whisper_device, self.settings.whisper_compute_type)
                self._model = WhisperModel(
                    self.settings.whisper_model,
                    device=self.settings.whisper_device,
                    compute_type=self.settings.whisper_compute_type,
                )
                log.info("faster-whisper ready")
        return self._model

    @property
    def ready(self) -> bool:
        return self._model is not None

    @property
    def error(self) -> str | None:
        return self._error

    def preload(self) -> None:
        def run():
            try:
                self._load()
            except STTUnavailable:
                pass  # already logged; calls will report it

        threading.Thread(target=run, daemon=True).start()

    def transcribe_sync(self, pcm16: bytes, language: str | None = None) -> str:
        if len(pcm16) < SAMPLE_RATE // 5 * 2:  # < 200 ms of audio
            return ""
        audio = np.frombuffer(pcm16, dtype=np.int16).astype(np.float32) / 32768.0
        lang = language or self.settings.stt_language
        segments, info = self._load().transcribe(
            audio,
            language=lang,
            beam_size=1,
            vad_filter=True,
            condition_on_previous_text=False,
            initial_prompt=PROMPTS.get(lang) if lang else None,  # a prompt skews auto-detection
        )
        text = " ".join(
            s.text.strip() for s in segments if _is_speech(s.no_speech_prob, s.avg_logprob)
        ).strip()
        detected = _LANG.get(lang or info.language)
        if lang is None and _needs_urdu_retry(text, detected):
            return self.transcribe_sync(pcm16, "ur")  # Hindi / Punjabi label on Urdu speech
        return Heard(text, detected)

    async def transcribe(self, pcm16: bytes) -> str:
        return await asyncio.to_thread(self.transcribe_sync, pcm16)


def _wav(pcm16: bytes) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm16)
    return buf.getvalue()


class GroqWhisperSTT:
    """Whisper large-v3 hosted on Groq — used when local faster-whisper can't run."""

    name = "groq-whisper"
    ready = True
    error = None

    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None):
        self.settings = settings
        self._client = client or httpx.AsyncClient(
            base_url="https://api.groq.com/openai/v1",
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            timeout=30,
        )

    async def transcribe(self, pcm16: bytes, language: str | None = None) -> str:
        if len(pcm16) < SAMPLE_RATE // 5 * 2:
            return ""
        lang = language or self.settings.stt_language
        data = {
            "model": self.settings.groq_stt_model,
            "response_format": "verbose_json",
            "temperature": "0",
        }
        if lang:  # with auto-detection a prompt makes Whisper hallucinate (it once produced Chinese)
            data["language"] = lang
            data["prompt"] = PROMPTS.get(lang, "")
        r = await self._client.post(
            "/audio/transcriptions", files={"file": ("speech.wav", _wav(pcm16), "audio/wav")}, data=data
        )
        r.raise_for_status()
        body = r.json()
        segments = body.get("segments")
        if segments:
            text = " ".join(
                (s.get("text") or "").strip() for s in segments
                if _is_speech(s.get("no_speech_prob"), s.get("avg_logprob"))
            ).strip()
        else:
            text = (body.get("text") or "").strip()
        detected = _LANG.get(lang or (body.get("language") or "").lower())
        if lang is None and _needs_urdu_retry(text, detected):
            return await self.transcribe(pcm16, "ur")  # Hindi / Punjabi label on Urdu speech
        return Heard(text, detected)

    async def aclose(self) -> None:
        await self._client.aclose()


class SpeechToText:
    """STT_PROVIDER=auto: local faster-whisper when it loads, otherwise Groq Whisper (if a key is set).
    STT_PROVIDER=groq: only Groq Whisper large-v3 over the API (far better on phone audio, free tier);
    no local model is loaded, so the laptop's CPU stays free."""

    def __init__(self, settings: Settings):
        self.settings = settings
        provider = settings.stt_provider
        self.cloud = GroqWhisperSTT(settings) if provider in ("auto", "groq") and settings.groq_api_key else None
        self.prefer_cloud = provider == "groq" and self.cloud is not None
        self.local = WhisperSTT(settings) if provider in ("auto", "faster-whisper") else None

    @property
    def _local_failed(self) -> bool:
        return self.local is None or self.local.error is not None

    @property
    def name(self) -> str:
        if self.prefer_cloud:
            return "groq-whisper"
        if self.local and self.local.ready:
            return "faster-whisper"
        if self.local and not self._local_failed:
            return "faster-whisper (loading)"
        return "groq-whisper" if self.cloud else "unavailable"

    @property
    def ready(self) -> bool:
        return self.prefer_cloud or bool((self.local and self.local.ready) or (self.cloud and self._local_failed))

    @property
    def error(self) -> str | None:
        return self.local.error if self.local else None

    def preload(self) -> None:
        if self.local:
            self.local.preload()

    async def transcribe(self, pcm16: bytes) -> str:
        if self.prefer_cloud:
            try:
                return await self.cloud.transcribe(pcm16)
            except Exception as exc:  # one retry for a network blip, then tell the dashboard
                log.warning("Groq Whisper failed, retrying once: %s", str(exc)[:200])
                try:
                    return await self.cloud.transcribe(pcm16)
                except Exception as again:
                    raise STTUnavailable(f"Groq Whisper failed: {again}") from again
        if self.local and not self.local.ready and self.local.error is None:
            # First call while the local model is still probing: wait for it instead of guessing.
            try:
                await asyncio.to_thread(self.local._load)
            except STTUnavailable:
                pass
        if self.local and self.local.ready:
            return await self.local.transcribe(pcm16)
        if self.cloud:
            return await self.cloud.transcribe(pcm16)
        raise STTUnavailable(self.local.error if self.local else "No speech-to-text provider configured")

    async def aclose(self) -> None:
        if self.cloud:
            await self.cloud.aclose()
