"""Measure faster-whisper speed on this machine.

    python scripts/bench_stt.py path/to/16k-mono.wav [language] [model]
"""

import sys
import time
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import Settings  # noqa: E402
from app.stt import WhisperSTT  # noqa: E402


def main() -> None:
    path = sys.argv[1]
    language = sys.argv[2] if len(sys.argv) > 2 else "ur"
    model = sys.argv[3] if len(sys.argv) > 3 else None

    with wave.open(path, "rb") as w:
        assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2, "need 16 kHz mono PCM16"
        pcm = w.readframes(w.getnframes())
    seconds = len(pcm) / 32000

    settings = Settings(**({"whisper_model": model} if model else {}))
    stt = WhisperSTT(settings)

    t = time.perf_counter()
    stt._load()
    print(f"model '{settings.whisper_model}' loaded in {time.perf_counter() - t:.1f}s")

    for run in (1, 2):
        t = time.perf_counter()
        text = stt.transcribe_sync(pcm, language=language)
        took = time.perf_counter() - t
        print(f"run {run}: {seconds:.1f}s of audio → {took * 1000:.0f} ms ({took / seconds:.2f}x real time)")
    print("text:", text)


if __name__ == "__main__":
    main()
