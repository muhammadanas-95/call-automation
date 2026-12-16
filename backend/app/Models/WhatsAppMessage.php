<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsAppMessage extends Model
{
    protected $table = 'whatsapp_messages';

    protected $fillable = [
        'order_id', 'direction', 'chat_id', 'kind', 'body', 'status', 'provider_message_id', 'error', 'sent_at',
        'attempts', 'next_attempt_at',
    ];

    protected function casts(): array
    {
        return ['sent_at' => 'datetime', 'next_attempt_at' => 'datetime', 'attempts' => 'integer'];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
