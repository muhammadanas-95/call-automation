<?php

namespace App\Support;

final class Address
{
    /**
     * Tidies a delivery address typed by a customer (or heard on a call):
     * one line, single spaces, no empty parts, and no part repeated — browser autofill
     * often appends the saved address to what was already typed.
     *
     * "main road zafarcolony sargodha\nmain road zafarcolony sargodha" → "main road zafarcolony sargodha"
     * "House 12\n Street 4 ,, Johar Town"                              → "House 12, Street 4, Johar Town"
     */
    public static function clean(?string $address): ?string
    {
        if ($address === null) {
            return null;
        }

        $parts = preg_split('/[\r\n]+|\s*,\s*/u', $address) ?: [];
        $seen = [];
        $kept = [];

        foreach ($parts as $part) {
            $part = trim(preg_replace('/\s+/u', ' ', $part));
            if ($part === '') {
                continue;
            }
            $part = self::undouble($part);
            $key = mb_strtolower($part);
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $kept[] = $part;
        }

        return implode(', ', $kept);
    }

    /** "abc def abc def" → "abc def" (the same text pasted twice on one line). */
    private static function undouble(string $text): string
    {
        $words = explode(' ', $text);
        $half = intdiv(count($words), 2);
        if (count($words) % 2 === 0 && $half > 0
            && mb_strtolower(implode(' ', array_slice($words, 0, $half))) === mb_strtolower(implode(' ', array_slice($words, $half)))) {
            return implode(' ', array_slice($words, 0, $half));
        }

        return $text;
    }
}
