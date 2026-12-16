<?php

namespace App\Support;

use DateTimeInterface;

final class Iso
{
    /** UTC ISO-8601 with milliseconds, e.g. 2026-11-10T06:24:00.000Z (what JavaScript's Date expects). */
    public static function format(?DateTimeInterface $date): ?string
    {
        if ($date === null) {
            return null;
        }

        // Copy first: Carbon instances are mutable and belong to the model.
        return \DateTimeImmutable::createFromInterface($date)
            ->setTimezone(new \DateTimeZone('UTC'))
            ->format('Y-m-d\TH:i:s.v\Z');
    }
}
