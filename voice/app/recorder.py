"""Records a call as a stereo WAV: customer on the left channel, agent on the right.

The customer's mic frames arrive continuously in real time, so their track is simply appended.
The agent's audio is streamed faster than real time, so each utterance is placed at the moment it
started and played back to back (like the browser does); if the customer interrupts, the rest of
that utterance is cut, because the browser stopped playing it."""

import io
import time
import wave

import numpy as np

SAMPLE_RATE = 16_000


class CallRecorder:
    def __init__(self, max_seconds: int = 20 * 60):
        self._t0 = time.monotonic()
        self._max_bytes = max_seconds * SAMPLE_RATE * 2
        self._customer = bytearray()
        self._agent: list[list] = []  # [start_sample, pcm bytearray, kept_samples | None]

    def _now(self) -> int:
        return int((time.monotonic() - self._t0) * SAMPLE_RATE)

    def customer(self, pcm: bytes) -> None:
        if len(self._customer) < self._max_bytes:
            self._customer.extend(pcm)

    def agent_start(self) -> None:
        start = self._now()
        if self._agent:  # the browser queues utterances back to back
            prev_start, prev_pcm, prev_kept = self._agent[-1]
            start = max(start, prev_start + (prev_kept if prev_kept is not None else len(prev_pcm) // 2))
        self._agent.append([start, bytearray(), None])

    def agent(self, pcm: bytes) -> None:
        if self._agent:
            self._agent[-1][1].extend(pcm)

    def agent_interrupted(self) -> None:
        """The customer talked over the agent: playback stopped now."""
        if self._agent and self._agent[-1][2] is None:
            start, pcm, _ = self._agent[-1]
            self._agent[-1][2] = max(0, min(len(pcm) // 2, self._now() - start))

    def wav(self) -> bytes | None:
        customer = np.frombuffer(bytes(self._customer[: len(self._customer) // 2 * 2]), dtype=np.int16)
        segments = [(start, np.frombuffer(bytes(pcm[: len(pcm) // 2 * 2]), dtype=np.int16)[:kept]) for start, pcm, kept in self._agent]
        end = max([len(customer)] + [start + len(seg) for start, seg in segments])
        end = min(end, self._max_bytes // 2)
        if end == 0:
            return None

        stereo = np.zeros((end, 2), dtype=np.int16)
        stereo[: min(len(customer), end), 0] = customer[:end]
        for start, seg in segments:
            if start >= end:
                continue
            seg = seg[: end - start]
            stereo[start : start + len(seg), 1] = seg

        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SAMPLE_RATE)
            w.writeframes(stereo.tobytes())
        return buf.getvalue()
