<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Call extends Model
{
    /** Outcomes that settle the order — no retry after these. */
    public const FINAL_OUTCOMES = ['confirmed', 'cancelled', 'wrong_number'];

    protected $fillable = [
        'started_at', 'ended_at', 'duration', 'outcome', 'language', 'transcript', 'recording_path', 'recording_bytes',
    ];

    protected $hidden = ['recording_path'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
            'duration' => 'integer',
            'transcript' => 'array',
            'recording_bytes' => 'integer',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function isDecisive(): bool
    {
        return in_array($this->outcome, ['confirmed', 'cancelled'], true);
    }
}
