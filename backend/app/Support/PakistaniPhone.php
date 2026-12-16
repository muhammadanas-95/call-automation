<?php

namespace App\Support;

final class PakistaniPhone
{
    /**
     * Normalises a Pakistani mobile number to E.164.
     * Accepts 03001234567, 3001234567, 923001234567, +92 300-1234567 → "+923001234567".
     */
    public static function normalize(?string $input): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $input);

        $national = match (true) {
            strlen($digits) === 11 && str_starts_with($digits, '03') => substr($digits, 1),
            strlen($digits) === 10 && str_starts_with($digits, '3') => $digits,
            strlen($digits) === 12 && str_starts_with($digits, '923') => substr($digits, 2),
            default => null,
        };

        return $national === null ? null : '+92'.$national;
    }
}
