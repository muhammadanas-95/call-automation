<?php

namespace App\Services\WhatsApp;

use App\Support\Address;
use App\Support\PakistaniPhone;

/**
 * What a customer's WhatsApp reply means. Confirm/cancel accept the everyday ways people say it (1, haan,
 * theek hai, cancel, nahi…); changing the address or phone needs the UPDATE format, nothing else.
 */
final class CustomerReply
{
    public const CONFIRM = 'confirm';

    public const CANCEL = 'cancel';

    public const UPDATE = 'update';

    public const BAD_UPDATE = 'bad_update';

    public const UNKNOWN = 'unknown';

    private const CONFIRM_WORDS = [
        '1', 'yes', 'y', 'yeah', 'yup', 'ok', 'okay', 'ok ji', 'done', 'sure', 'confirm', 'confirmed', 'confirm it',
        'confirm karein', 'confirm kar dein', 'confirm kar do', 'confirm hai', 'haan', 'han', 'haa', 'ha', 'hn', 'ji',
        'jee', 'ji haan', 'jee haan', 'haan ji', 'han ji', 'theek hai', 'thik hai', 'theek', 'thik', 'bhej do',
        'bhej dein', 'ہاں', 'جی', 'جی ہاں', 'ٹھیک ہے', 'کنفرم',
    ];

    private const CANCEL_WORDS = [
        '2', 'no', 'n', 'nope', 'cancel', 'cancelled', 'cancel it', 'cancel karein', 'cancel kar dein', 'cancel kar do',
        'nahi', 'nahin', 'nai', 'na', 'nahi chahiye', 'nahin chahiye', 'mat bhejo', 'mat bhejein', 'نہیں', 'کینسل',
        'نہیں چاہیے',
    ];

    private const FIELDS = [
        'address' => 'address', 'addr' => 'address', 'pata' => 'address',
        'city' => 'city', 'shehar' => 'city', 'sheher' => 'city',
        'phone' => 'phone', 'number' => 'phone', 'mobile' => 'phone', 'contact' => 'phone', 'phone number' => 'phone',
    ];

    /** @param  list<string>  $errors */
    private function __construct(
        public readonly string $type,
        public readonly ?string $address = null,
        public readonly ?string $city = null,
        public readonly ?string $phone = null,
        public readonly array $errors = [],
    ) {}

    public static function parse(string $text): self
    {
        $lines = array_values(array_filter(array_map('trim', preg_split('/\R/u', $text) ?: []), fn ($l) => $l !== ''));
        if ($lines === []) {
            return new self(self::UNKNOWN);
        }

        if (preg_match('/^[*_\s]*update\b[*_:\s-]*(.*)$/iu', $lines[0], $m)) {
            if (trim($m[1]) !== '') {
                $lines[0] = $m[1]; // "UPDATE Address: …" on one line
            } else {
                array_shift($lines);
            }

            return self::parseUpdate($lines);
        }

        $words = self::normalize($text);
        if (in_array($words, self::CONFIRM_WORDS, true) || preg_match('/^(👍|✅|👌)+$/u', trim($text))) {
            return new self(self::CONFIRM);
        }
        if (in_array($words, self::CANCEL_WORDS, true) || preg_match('/^❌+$/u', trim($text))) {
            return new self(self::CANCEL);
        }

        return new self(self::fromSentence($words));
    }

    /**
     * A sentence that clearly asks for one thing: "Kindly confirm my order", "please cancel it". Anything mixed
     * or negated ("don't cancel", "confirm nahi karna") stays unknown, and the customer is asked again.
     */
    private static function fromSentence(string $words): string
    {
        $confirm = preg_match('/\b(confirm|confirmed|confirmation)\b|کنفرم/u', $words) === 1;
        $cancel = preg_match('/\b(cancel|cancelled|canceled)\b|کینسل/u', $words) === 1;
        $negated = preg_match("/\\b(not|dont|don t|do not|never|nahi|nahin|nai|mat|na)\\b|نہیں|مت/u", $words) === 1;

        return match (true) {
            $negated || $confirm === $cancel => self::UNKNOWN,
            $confirm => self::CONFIRM,
            default => self::CANCEL,
        };
    }

    public function changes(): array
    {
        return array_filter(['address' => $this->address, 'city' => $this->city, 'phone' => $this->phone]);
    }

    /** @param  list<string>  $lines */
    private static function parseUpdate(array $lines): self
    {
        $values = [];
        $last = null;
        foreach ($lines as $line) {
            $line = preg_replace('/^[•*\-\s]+/u', '', $line);
            if (preg_match('/^([\p{L} ]{2,20}?)\s*[:=\-]\s*(.*)$/u', $line, $m) && isset(self::FIELDS[mb_strtolower(trim($m[1]))])) {
                $last = self::FIELDS[mb_strtolower(trim($m[1]))];
                $values[$last] = trim($m[2]);
            } elseif ($last === 'address') {
                $values['address'] .= ', '.$line; // an address written over several lines
            }
        }

        // Lines copied from the template without filling them in don't count.
        $values = array_filter($values, fn ($v) => $v !== '' && ! in_array(mb_strtolower($v), WhatsAppTexts::PLACEHOLDERS, true));

        $errors = [];
        $address = $city = $phone = null;

        if (isset($values['address'])) {
            $address = Address::clean($values['address']);
            if (mb_strlen($address) < 10 || mb_strlen($address) > 500) {
                $errors[] = 'Address: write your full address — house, street and area';
                $address = null;
            }
        }
        if (isset($values['city'])) {
            $city = preg_replace('/\s+/u', ' ', $values['city']);
            if (! preg_match("/^[\p{L}][\p{L} .'-]{1,59}$/u", $city)) {
                $errors[] = 'City: write the name of your city, e.g. Lahore';
                $city = null;
            } else {
                $city = mb_convert_case($city, MB_CASE_TITLE);
            }
        }
        if (isset($values['phone'])) {
            $phone = PakistaniPhone::normalize($values['phone']);
            if ($phone === null) {
                $errors[] = 'Phone: write a Pakistani mobile number, e.g. 03001234567';
            }
        }
        if ($values === []) {
            $errors[] = 'Write the line you want to change after UPDATE, e.g. "Address: House 12, Street 4, Gulberg"';
        }

        return $errors === []
            ? new self(self::UPDATE, $address, $city, $phone)
            : new self(self::BAD_UPDATE, errors: $errors);
    }

    /** "Theek hai!!" → "theek hai" */
    private static function normalize(string $text): string
    {
        $text = mb_strtolower($text);
        $text = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $text);

        return trim(preg_replace('/\s+/u', ' ', $text));
    }
}
