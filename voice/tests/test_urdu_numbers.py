import pytest

from app.agent.urdu_numbers import rupees, spell_digits, to_urdu_words


@pytest.mark.parametrize(
    ("n", "words"),
    [
        (0, "صفر"),
        (7, "سات"),
        (19, "انیس"),
        (99, "ننانوے"),
        (100, "ایک سو"),
        (250, "دو سو پچاس"),
        (1299, "ایک ہزار دو سو ننانوے"),
        (3049, "تین ہزار انچاس"),
        (4698, "چار ہزار چھ سو اٹھانوے"),
        (14999, "چودہ ہزار نو سو ننانوے"),
        (125000, "ایک لاکھ پچیس ہزار"),
        (10_500_000, "ایک کروڑ پانچ لاکھ"),
    ],
)
def test_to_urdu_words(n, words):
    assert to_urdu_words(n) == words


def test_rupees():
    assert rupees(4499) == "چار ہزار چار سو ننانوے روپے"


def test_spell_digits_handles_western_and_urdu_digits():
    assert spell_digits("ڈیلیوری 2 سے 5 دن میں") == "ڈیلیوری دو سے پانچ دن میں"
    assert spell_digits("ڈلیوری ۲ سے ۵ ورکنگ ڈے") == "ڈلیوری دو سے پانچ ورکنگ ڈے"
    assert spell_digits("کل 4,698 روپے") == "کل چار ہزار چھ سو اٹھانوے روپے"
    assert spell_digits("کوئی نمبر نہیں") == "کوئی نمبر نہیں"
    assert spell_digits("1,25,000") == "ایک لاکھ پچیس ہزار"
    assert spell_digits("گھر 7, گلی 12") == "گھر سات, گلی بارہ"  # a plain comma is kept
