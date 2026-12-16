"""What the agent says, per language. Fixed lines keep order details (amount, address) exactly right;
the LLM is only used to understand the customer and to answer side questions.

The opening line already contains the delivery address, so one "yes" confirms the whole order. It is said as
short sentences with a pause (PAUSE) between them, so the customer can get a word in."""

from ..orvello import OrderInfo
from .urdu_numbers import rupees as _urdu_rupees
from .urdu_numbers import spell_digits, to_urdu_words


PAUSE = "‖"  # the voice pauses briefly here; never shown or sent to the LLM


def plain(text: str) -> str:
    return " ".join(text.replace(PAUSE, " ").split())


def _tidy(address: str) -> str:
    """One line, no trailing full stop (the sentence adds its own)."""
    return " ".join(address.split()).rstrip(" .۔،,")


class EnglishScript:
    lang = "en"

    @staticmethod
    def _items(order: OrderInfo) -> str:
        if not order.items:
            return "your items"
        first = order.items[0].name
        extra = len(order.items) - 1
        return f"{first} and {extra} more item{'s' if extra > 1 else ''}" if extra > 0 else first

    def greeting(self, order: OrderInfo, store: str, recorded: bool = False) -> str:
        return PAUSE.join(filter(None, [
            f"Hi {order.first_name}, this is {store}" + (" on a recorded line." if recorded else "."),
            "Thanks for shopping with us again!" if order.previous_confirmed else None,
            f"You ordered {self._items(order)}, {order.total:,} rupees, cash on delivery.",
            f"We'll deliver it to {_tidy(order.address)}, {order.city}.",
            "Shall I confirm your order?",
        ]))

    def reask(self, stage: str) -> str:
        return {
            "confirm_address": "Is that address correct, yes or no?",
            "collect_address": "Please tell me your new address.",
            "clarify_no": "Would you like to cancel the order, or change the delivery address?",
        }.get(stage, "Shall I confirm your order, yes or no?")

    def clarify_no(self) -> str:
        return "No problem. Would you like to cancel the order, or change the delivery address?"

    # --- address -------------------------------------------------------------
    def ask_new_address(self) -> str:
        return "Sure. Please tell me your complete new address."

    def read_back_new_address(self, address: str) -> str:
        return f"I've noted your new address as {_tidy(address)}. Is that correct?"

    # --- contact number (not changed on the call) ---------------------------
    def phone_redirect(self) -> str:
        return ("I'm not able to change the phone number on this call. To update it, please use the "
                "Contact us section on our website.")

    # --- general -------------------------------------------------------------
    def not_understood(self, stage: str) -> str:
        return "Sorry, I didn't catch that. " + self.reask(stage)

    def hold(self) -> str:
        return "Sure, I'm listening."

    def after_filler(self, stage: str) -> str:
        return self.reask(stage)

    def off_topic(self, stage: str, store: str) -> str:
        return f"I'm calling from {store} only about your order. " + self.reask(stage)

    def carry_on(self, stage: str) -> str:
        return "Alright. " + self.reask(stage)

    def verify(self, pending: str | None) -> str:
        return {
            "cancelled": "Just to be sure, should I cancel your order? Please say yes or no.",
            "callback": "No problem. Should we call you back a little later?",
            "wrong_number": "Just to be sure, you did not place this order, is that right?",
        }.get(pending or "", "Just to be sure, shall I confirm your order? Please say yes or no.")

    def speakable(self, answer: str) -> str:
        return answer

    CLOSING = {
        "confirmed": "Your order is confirmed and will reach you in two to five working days. Thank you, have a great day!",
        "cancelled": "No problem, I've cancelled your order. Thank you for your time. Goodbye!",
        "callback": "No problem, we'll call you back a little later. Goodbye!",
        "wrong_number": "Sorry for the trouble, it looks like we have the wrong number. Goodbye!",
        "unreachable": "I'm having trouble hearing you, so we'll call you back shortly. Goodbye!",
    }


class UrduScript:
    lang = "ur"

    def __init__(self, gender: str = "male"):
        # Urdu verbs agree with the speaker: رہا / سکا (male) vs رہی / سکی (female).
        self.female = gender == "female"

    def _g(self, male: str, female: str) -> str:
        return female if self.female else male

    @staticmethod
    def _items(order: OrderInfo) -> str:
        if not order.items:
            return "آپ کا سامان"
        first = order.items[0].name
        extra = len(order.items) - 1
        return f"{first} اور {to_urdu_words(extra)} دیگر چیزوں" if extra > 0 else first

    def greeting(self, order: OrderInfo, store: str, recorded: bool = False) -> str:
        return PAUSE.join(filter(None, [
            f"السلام علیکم {order.first_name}! میں {store} سے بات کر {self._g('رہا', 'رہی')} ہوں۔"
            + (" یہ کال ریکارڈ ہو رہی ہے۔" if recorded else ""),
            "دوبارہ خریداری کا بہت شکریہ!" if order.previous_confirmed else None,
            f"آپ نے {self._items(order)} کا آرڈر دیا ہے، {_urdu_rupees(order.total)}، کیش آن ڈیلیوری۔",
            f"ڈیلیوری {_tidy(order.address)}، {order.city} پر ہوگی۔",
            "کیا میں آرڈر کنفرم کر دوں؟",
        ]))

    def reask(self, stage: str) -> str:
        return {
            "confirm_address": "کیا یہ ایڈریس درست ہے؟ جی ہاں یا نہیں؟",
            "collect_address": "براہ کرم اپنا نیا ایڈریس بتا دیں۔",
            "clarify_no": "کیا آپ آرڈر کینسل کرنا چاہتے ہیں، یا ڈیلیوری ایڈریس تبدیل کرنا ہے؟",
        }.get(stage, "کیا میں آپ کا آرڈر کنفرم کر دوں؟ جی ہاں یا نہیں؟")

    def clarify_no(self) -> str:
        return "کوئی بات نہیں۔ کیا آپ آرڈر کینسل کرنا چاہتے ہیں، یا ڈیلیوری ایڈریس تبدیل کرنا ہے؟"

    # --- address -------------------------------------------------------------
    def ask_new_address(self) -> str:
        return "جی ضرور، براہ کرم اپنا مکمل نیا ایڈریس بتا دیں۔"

    def read_back_new_address(self, address: str) -> str:
        return f"میں نے نیا ایڈریس لکھ لیا ہے: {_tidy(address)}۔ کیا یہ درست ہے؟"

    # --- contact number (not changed on the call) ---------------------------
    def phone_redirect(self) -> str:
        return "معذرت، اس کال پر فون نمبر تبدیل نہیں ہو سکتا۔ نمبر تبدیل کرنے کے لیے ہماری ویب سائٹ کے کانٹیکٹ اَس سیکشن سے رابطہ کریں۔"

    # --- general -------------------------------------------------------------
    def not_understood(self, stage: str) -> str:
        return f"معاف کیجیے، میں ٹھیک سے سن نہیں {self._g('سکا', 'سکی')}۔ " + self.reask(stage)

    def hold(self) -> str:
        return f"جی، میں سن {self._g('رہا', 'رہی')} ہوں۔"

    def after_filler(self, stage: str) -> str:
        return "جی، " + self.reask(stage)

    def off_topic(self, stage: str, store: str) -> str:
        return f"میں {store} سے صرف آپ کے آرڈر کے بارے میں بات کر {self._g('رہا', 'رہی')} ہوں۔ " + self.reask(stage)

    def carry_on(self, stage: str) -> str:
        return "ٹھیک ہے۔ " + self.reask(stage)

    def verify(self, pending: str | None) -> str:
        sure = f"تسلی کے لیے پوچھ {self._g('رہا', 'رہی')} ہوں،"
        return {
            "cancelled": f"{sure} کیا میں آپ کا آرڈر کینسل کر دوں؟ جی ہاں یا نہیں؟",
            "callback": "کوئی بات نہیں۔ کیا ہم آپ کو تھوڑی دیر بعد دوبارہ کال کر لیں؟",
            "wrong_number": f"{sure} کیا یہ آرڈر آپ نے نہیں دیا؟",
        }.get(pending or "", f"{sure} کیا میں آپ کا آرڈر کنفرم کر دوں؟ جی ہاں یا نہیں؟")

    def speakable(self, answer: str) -> str:
        # Urdu voices misread digits ("2 سے 5 دن") — spell them out.
        return spell_digits(answer)

    CLOSING = {
        "confirmed": "آپ کا آرڈر کنفرم ہو گیا ہے اور دو سے پانچ دن میں آپ تک پہنچ جائے گا۔ بہت شکریہ، اللہ حافظ!",
        "cancelled": "ٹھیک ہے، آپ کا آرڈر کینسل کر دیا گیا ہے۔ وقت دینے کا شکریہ، اللہ حافظ!",
        "callback": "کوئی بات نہیں، ہم آپ کو بعد میں دوبارہ کال کر لیں گے۔ اللہ حافظ!",
        "wrong_number": "معذرت، شاید غلط نمبر پر کال ہو گئی۔ اللہ حافظ!",
        "unreachable": "آواز صاف نہیں آ رہی، ہم آپ کو تھوڑی دیر میں دوبارہ کال کریں گے۔ اللہ حافظ!",
    }


_EN = EnglishScript()
_UR = {"male": UrduScript("male"), "female": UrduScript("female")}


def for_language(lang: str, gender: str = "male") -> EnglishScript | UrduScript:
    return _UR.get(gender, _UR["male"]) if lang == "ur" else _EN
