"""Numbers → spoken Urdu words, e.g. 4698 → "چار ہزار چھ سو اٹھانوے".

TTS voices read digits like "4,698" inconsistently (often half in English), so every amount
the agent says is spelled out. Uses the South Asian system: ہزار، لاکھ، کروڑ.
"""

import re

# Urdu has a distinct word for every number from 0 to 99.
_UNDER_100 = (
    "صفر ایک دو تین چار پانچ چھ سات آٹھ نو "
    "دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس "
    "بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس "
    "تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس "
    "چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس "
    "پچاس اکیاون باون تریپن چون پچپن چھپن ستاون اٹھاون انسٹھ "
    "ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر "
    "ستر اکہتر بہتر تہتر چوہتر پچھتر چھہتر ستتر اٹھتر اناسی "
    "اسی اکاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی "
    "نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے"
).split()

assert len(_UNDER_100) == 100

_SCALES = ((10_000_000, "کروڑ"), (100_000, "لاکھ"), (1_000, "ہزار"), (100, "سو"))


def to_urdu_words(n: int) -> str:
    if n < 0:
        return "منفی " + to_urdu_words(-n)
    if n < 100:
        return _UNDER_100[n]

    parts: list[str] = []
    for value, word in _SCALES:
        if n >= value:
            count, n = divmod(n, value)
            parts.append(f"{to_urdu_words(count)} {word}")
    if n:
        parts.append(_UNDER_100[n])
    return " ".join(parts)


def rupees(amount: int) -> str:
    return f"{to_urdu_words(amount)} روپے"


# Western (0-9) or Urdu/Arabic-Indic digits; a comma counts only as a thousands separator (4,698 / 1,25,000).
_NUMBER = re.compile(r"\d{1,3}(?:[,٬]\d{2,3})+(?!\d)|\d+")


def spell_digits(text: str) -> str:
    """Replaces every number in a sentence with Urdu words, so the voice never reads raw digits."""

    def repl(m: re.Match[str]) -> str:
        digits = re.sub(r"[,٬]", "", m.group(0))
        return to_urdu_words(int(digits)) if digits.isdigit() else m.group(0)

    return _NUMBER.sub(repl, text)
