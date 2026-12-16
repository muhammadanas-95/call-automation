<?php

namespace App\Http\Resources;

use App\Support\Iso;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Full order, for the merchant dashboard only.
 *
 * @mixin \App\Models\Order
 */
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'orderNumber' => $this->order_number,
            'customerName' => $this->customer_name,
            'phone' => $this->phone,
            'city' => $this->city,
            'address' => $this->address,
            'notes' => $this->notes ?? '',
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'productId' => $i->product_slug,
                'name' => $i->product_name,
                'image' => $i->product_image,
                'price' => $i->unit_price,
                'quantity' => $i->quantity,
            ])->values()),
            'subtotal' => $this->subtotal,
            'shipping' => $this->shipping,
            'total' => $this->total,
            'paymentMethod' => 'COD',
            'status' => $this->status->value,
            'source' => $this->source,
            'createdAt' => Iso::format($this->created_at),
            'updatedAt' => Iso::format($this->updated_at),
            'statusChangedAt' => Iso::format($this->status_changed_at),
            'callAttempts' => $this->call_attempts,
            'lastCallAt' => Iso::format($this->last_call_at),
            'nextCallAt' => Iso::format($this->next_call_at),
            'held' => $this->held_at !== null,
            'holdReason' => $this->hold_reason,
            'calls' => $this->whenLoaded('calls', fn () => $this->calls->map(fn ($c) => [
                'id' => $c->id,
                'startedAt' => Iso::format($c->started_at),
                'duration' => $c->duration,
                'outcome' => $c->outcome,
                'language' => $c->language,
                'transcript' => $c->transcript,
                'hasRecording' => $c->recording_path !== null,
            ])->values()),
            'whatsappReminderAt' => Iso::format($this->whatsapp_reminder_at),
            'whatsapp' => $this->whenLoaded('whatsappMessages', fn () => $this->whatsappMessages->map(fn ($m) => [
                'id' => $m->id,
                'direction' => $m->direction,
                'kind' => $m->kind,
                'body' => $m->body,
                'status' => $m->status,
                'error' => $m->error,
                'createdAt' => Iso::format($m->created_at),
                'sentAt' => Iso::format($m->sent_at),
            ])->values()),
            'events' => $this->whenLoaded('events', fn () => $this->events->map(fn ($e) => [
                'id' => $e->id,
                'type' => $e->type,
                'message' => $e->message,
                'createdAt' => Iso::format($e->created_at),
            ])->values()),
        ];
    }
}
