import io
import time
import wave

import numpy as np

from app.recorder import CallRecorder


def channels(data: bytes):
    with wave.open(io.BytesIO(data)) as w:
        assert w.getnchannels() == 2 and w.getframerate() == 16000
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2)


def test_customer_left_agent_right():
    rec = CallRecorder()
    rec.customer(np.full(16000, 100, dtype=np.int16).tobytes())   # 1 s of customer
    rec.agent_start()
    rec.agent(np.full(8000, 200, dtype=np.int16).tobytes())       # 0.5 s of agent
    frames = channels(rec.wav())
    assert (frames[:, 0] == 100).sum() == 16000
    assert (frames[:, 1] == 200).sum() == 8000


def test_utterances_play_back_to_back_and_interruptions_cut_the_rest():
    rec = CallRecorder()
    rec.agent_start()
    rec.agent(np.full(16000, 1, dtype=np.int16).tobytes())       # 1 s, streamed instantly
    rec.agent_start()                                            # next one queues after the first
    rec.agent(np.full(16000, 2, dtype=np.int16).tobytes())
    time.sleep(0.05)
    frames = channels(rec.wav())
    first_two = np.flatnonzero(frames[:, 1] == 2)[0]
    assert first_two >= 16000                                    # not overlapping the first utterance

    cut = CallRecorder()
    cut.agent_start()
    cut.agent(np.full(16000 * 5, 3, dtype=np.int16).tobytes())   # 5 s sent…
    time.sleep(0.2)
    cut.agent_interrupted()                                      # …but the customer cut in after ~0.2 s
    played = (channels(cut.wav())[:, 1] == 3).sum()
    assert 2000 < played < 16000


def test_empty_call_has_no_recording():
    assert CallRecorder().wav() is None
