<?php

namespace App\Models;

use App\Enums\OrderStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Order extends Model
{
    protected $fillable = [
        'customer_name', 'phone', 'city', 'address', 'notes', 'subtotal', 'shipping',
        'total', 'payment_method', 'status', 'source', 'status_changed_at',
        'call_attempts', 'last_call_at', 'next_call_at', 'held_at', 'hold_reason',
        'whatsapp_reminder_at', 'whatsapp_reminded_at',
    ];

    protected $hidden = ['public_token'];

    protected function casts(): array
    {
        return [
            'status' => OrderStatus::class,
            'subtotal' => 'integer',
            'shipping' => 'integer',
            'total' => 'integer',
            'status_changed_at' => 'datetime',
            'call_attempts' => 'integer',
            'last_call_at' => 'datetime',
            'next_call_at' => 'datetime',
            'held_at' => 'datetime',
            'whatsapp_reminder_at' => 'datetime',
            'whatsapp_reminded_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Order $order) {
            $order->public_token ??= Str::random(48);
        });
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(OrderEvent::class)->orderBy('created_at')->orderBy('id');
    }

    public function calls(): HasMany
    {
        return $this->hasMany(Call::class)->orderBy('started_at')->orderBy('id');
    }

    public function whatsappMessages(): HasMany
    {
        return $this->hasMany(WhatsAppMessage::class)->orderBy('id');
    }

    public function isHeld(): bool
    {
        return $this->held_at !== null;
    }

    public function itemCount(): int
    {
        return (int) $this->items->sum('quantity');
    }

    /** Free-text search across customer name, city, phone and order number. */
    public function scopeSearch(Builder $query, ?string $term): Builder
    {
        $term = trim((string) $term);
        if ($term === '') {
            return $query;
        }

        return $query->where(function (Builder $q) use ($term) {
            $q->where('customer_name', 'like', "%{$term}%")
                ->orWhere('city', 'like', "%{$term}%")
                ->orWhere('order_number', 'like', '%'.strtoupper($term).'%');

            $digits = preg_replace('/\D/', '', $term);
            if ($digits !== '') {
                // "0300 123" and "+92300123" should both match "+92300123…"
                $q->orWhere('phone', 'like', '%'.ltrim($digits, '0').'%');
            }
        });
    }
}
