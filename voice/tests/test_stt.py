import pytest

from app.stt import Heard, _needs_urdu_retry


@pytest.mark.parametrize("text,detected", [
    ("恨之地界。", "en"),        # Whisper hallucinated Chinese for "Haan ji, theek hai"
    ("हाँ जी ठीक है", "ur"),     # Urdu written in Devanagari
    ("کچھ", None),              # language Whisper couldn't name
    ("you", "en"),              # Whisper's stock guess for an Urdu question it couldn't make out
    ("Thanks for watching!", "en"),
])
def test_wrong_script_or_unknown_language_is_retried_as_urdu(text, detected):
    assert _needs_urdu_retry(text, detected)


@pytest.mark.parametrize("text,detected", [
    ("Hanji Thikar.", "en"),
    ("جی ہاں، کر دیں۔", "ur"),
    ("My number is 0300 1234567.", "en"),
    ("Café – “okay”", "en"),
    ("Thank you", "en"),        # a real answer (it means yes), not a hallucination
    ("Are you there?", "en"),
    ("", None),
])
def test_normal_transcripts_are_kept(text, detected):
    assert not _needs_urdu_retry(text, detected)


def test_heard_is_a_string_that_remembers_its_language():
    heard = Heard("جی ہاں", "ur")
    assert heard == "جی ہاں" and heard.language == "ur" and heard.split() == ["جی", "ہاں"]


def test_noise_segments_are_dropped_before_they_become_words():
    """Phone-line noise that Whisper writes as "Thank you." has a high no-speech probability and low confidence."""
    from app.stt import _is_speech

    assert not _is_speech(0.9, -1.4)       # noise: dropped
    assert _is_speech(0.9, -0.3)           # confident words despite a quiet start: kept
    assert _is_speech(0.1, -1.4)           # unsure words, but clearly speech: kept
    assert _is_speech(None, None)          # provider gave no scores: kept
