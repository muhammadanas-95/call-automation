<?php

namespace App\Services\WhatsApp;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\WhatsAppMessage;
use App\Services\OrderService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * The WhatsApp side of order confirmation:
 *
 *  1. Order placed → order summary, delivery address (+ reply 1/2) and how to change details.
 *  2. Customer replies 1 / 2 → order confirmed / cancelled. "UPDATE …" → address, city or phone changed, and
 *     the summary and new address are sent again.
 *  3. No reply in time → a reminder, and the AI call is scheduled 30 minutes later.
 *  4. Calls run out without a decision → the order goes on hold and the customer is told.
 *
 * Messages are queued in the database and sent by `php artisan whatsapp:run`, which also reads replies.
 */
class WhatsAppService
{
    /** A dropped connection is retried after 10 s, 30 s, 1 min, 2 min and 5 min, then the message is marked failed. */
    private const RETRY_AFTER_SECONDS = [10, 30, 60, 120, 300];

    public function __construct(
        private readonly OrderService $orders,
        private readonly ?WhatsAppGateway $gateway,
    ) {}

    public function enabled(): bool
    {
        return $this->gateway !== null;
    }

    /** +923001112233 → 923001112233@c.us */
    public static function chatIdFor(string $phone): string
    {
        return ltrim($phone, '+').'@c.us';
    }

    // ------------------------------------------------------------------ order lifecycle

    /** Right after checkout. Orders on fraud hold get nothing: the merchant decides on those first. */
    public function orderPlaced(Order $order): void
    {
        if (! $this->enabled() || $order->isHeld() || $order->status !== OrderStatus::Pending) {
            return;
        }

        DB::transaction(function () use ($order) {
            $this->queue($order, 'summary', WhatsAppTexts::summary($order));
            $this->queue($order, 'confirm', WhatsAppTexts::confirm());
            $order->update(['whatsapp_reminder_at' => now()->addMinutes((int) config('orvello.whatsapp.reminder_after_minutes'))]);
            $order->events()->create([
                'type' => 'whatsapp:sent',
                'message' => 'Order details sent to the customer on WhatsApp',
                'created_at' => now(),
            ]);
        });
    }

    /** The order was confirmed or cancelled elsewhere (AI call, dashboard): tell the customer on the same chat. */
    public function statusChanged(Order $order): void
    {
        if (! $this->enabled() || ! $this->hasConversation($order)) {
            return;
        }
        match ($order->status) {
            OrderStatus::Confirmed => $this->queue($order, 'confirmed', WhatsAppTexts::confirmed($order)),
            OrderStatus::Cancelled => $this->queue($order, 'cancelled', WhatsAppTexts::cancelled($order)),
            default => null,
        };
        $order->update(['whatsapp_reminder_at' => null]);
    }

    /** All retry calls ended without a decision and the order is now on hold. */
    public function orderHeld(Order $order): void
    {
        if ($this->enabled() && $this->hasConversation($order)) {
            $this->queue($order, 'held', WhatsAppTexts::held($order));
        }
    }

    /** Sends the reminder for orders nobody answered, and schedules their AI call. Returns how many. */
    public function sendDueReminders(): int
    {
        if (! $this->enabled()) {
            return 0;
        }
        $callIn = (int) config('orvello.whatsapp.call_after_reminder_minutes');
        $due = Order::query()
            ->where('status', OrderStatus::Pending->value)
            ->whereNull('held_at')
            ->whereNotNull('whatsapp_reminder_at')
            ->where('whatsapp_reminder_at', '<=', now())
            ->limit(50)
            ->get();

        foreach ($due as $order) {
            DB::transaction(function () use ($order, $callIn) {
                $this->queue($order, 'reminder', WhatsAppTexts::reminder($order, $callIn));
                $callAt = now()->addMinutes($callIn);
                $order->update([
                    'whatsapp_reminder_at' => null,
                    'whatsapp_reminded_at' => now(),
                    // Don't move a retry the call schedule already set.
                    'next_call_at' => $order->next_call_at ?? $callAt,
                ]);
                $order->events()->create([
                    'type' => 'whatsapp:reminder',
                    'message' => "No reply on WhatsApp — reminder sent, AI call scheduled in {$callIn} minutes",
                    'meta' => ['callAt' => $order->next_call_at->toIso8601String()],
                    'created_at' => now(),
                ]);
            });
        }

        return $due->count();
    }

    // ------------------------------------------------------------------ provider I/O

    /** Sends queued messages, oldest first. Returns how many went out. */
    public function deliverQueued(int $limit = 20): int
    {
        if (! $this->enabled()) {
            return 0;
        }
        $sent = 0;
        $waiting = []; // chats with a message waiting for a retry: later ones wait too, so the order stays right
        $messages = WhatsAppMessage::query()->where('direction', 'out')->where('status', 'queued')->orderBy('id')->limit($limit)->get();

        foreach ($messages as $message) {
            if (isset($waiting[$message->chat_id])) {
                continue;
            }
            if ($message->next_attempt_at && $message->next_attempt_at->isFuture()) {
                $waiting[$message->chat_id] = true;

                continue;
            }
            try {
                $id = $this->gateway->send($message->chat_id, $message->body);
                $message->update(['status' => 'sent', 'provider_message_id' => $id, 'sent_at' => now(), 'error' => null, 'next_attempt_at' => null]);
                $sent++;
            } catch (WhatsAppException $e) {
                $attempts = $message->attempts + 1;
                $retry = $e->retryable && $attempts < count(self::RETRY_AFTER_SECONDS) + 1;
                $message->update([
                    'status' => $retry ? 'queued' : 'failed',
                    'attempts' => $attempts,
                    'next_attempt_at' => $retry ? now()->addSeconds(self::RETRY_AFTER_SECONDS[$attempts - 1]) : null,
                    'error' => mb_substr($e->getMessage(), 0, 255),
                ]);
                $waiting[$message->chat_id] = true;
                Log::warning($retry ? 'WhatsApp message will be retried' : 'WhatsApp message not sent', [
                    'message' => $message->id, 'attempt' => $attempts, 'reason' => $e->getMessage(),
                ]);
            }
        }

        return $sent;
    }

    /** Reads and handles everything customers sent since the last run. Returns how many replies were handled. */
    public function receive(int $limit = 20): int
    {
        if (! $this->enabled()) {
            return 0;
        }
        $handled = 0;
        for ($i = 0; $i < $limit; $i++) {
            $incoming = $this->gateway->nextIncoming();
            if ($incoming === null) {
                break;
            }
            try {
                if ($incoming->isText() && $this->handleReply($incoming->chatId, $incoming->text, $incoming->providerMessageId)) {
                    $handled++;
                }
            } catch (Throwable $e) {
                // Never let one bad message block the queue behind it.
                Log::error('WhatsApp reply could not be handled', ['error' => $e->getMessage()]);
            } finally {
                $this->gateway->acknowledge($incoming);
            }
        }

        return $handled;
    }

    // ------------------------------------------------------------------ replies

    /**
     * Acts on one customer message. Returns false when the chat isn't about any of our orders (it is ignored
     * and not stored — it could be anyone messaging this number).
     */
    public function handleReply(string $chatId, string $text, ?string $providerId = null): bool
    {
        $order = $this->orderForChat($chatId);
        if ($order === null) {
            return false;
        }

        DB::transaction(function () use ($order, $chatId, $text, $providerId) {
            $order->whatsappMessages()->create([
                'direction' => 'in', 'chat_id' => $chatId, 'kind' => 'reply', 'body' => mb_substr($text, 0, 2000),
                'status' => 'received', 'provider_message_id' => $providerId, 'sent_at' => now(),
            ]);

            // Logged before acting on it, so the activity reads "customer replied" → "order confirmed".
            $event = $order->events()->create([
                'type' => 'whatsapp:reply',
                'message' => 'Customer replied on WhatsApp: “'.mb_strimwidth(preg_replace('/\s+/u', ' ', trim($text)), 0, 80, '…').'”',
                'created_at' => now(),
            ]);

            $reply = CustomerReply::parse($text);
            $action = match ($reply->type) {
                CustomerReply::CONFIRM => $this->confirm($order),
                CustomerReply::CANCEL => $this->cancel($order),
                CustomerReply::UPDATE => $this->applyUpdate($order, $reply),
                CustomerReply::BAD_UPDATE => $this->rejectUpdate($order, $reply),
                default => $this->notUnderstood($order),
            };
            $event->update(['meta' => ['action' => $action]]);
        });

        return true;
    }

    private function confirm(Order $order): string
    {
        if ($order->status === OrderStatus::Cancelled) {
            $this->queue($order, 'reply', WhatsAppTexts::alreadyCancelled($order));

            return 'ignored';
        }
        if ($order->status === OrderStatus::Confirmed) {
            $this->queue($order, 'reply', WhatsAppTexts::alreadyConfirmed($order));

            return 'ignored';
        }
        $this->orders->updateStatus($order, OrderStatus::Confirmed, 'customer confirmed on WhatsApp');
        $order->update(['whatsapp_reminder_at' => null]);
        $this->queue($order, 'confirmed', WhatsAppTexts::confirmed($order));

        return 'confirmed';
    }

    private function cancel(Order $order): string
    {
        if ($order->status === OrderStatus::Cancelled) {
            $this->queue($order, 'reply', WhatsAppTexts::alreadyCancelled($order));

            return 'ignored';
        }
        if ($order->status === OrderStatus::Confirmed) {
            $this->queue($order, 'reply', WhatsAppTexts::alreadyConfirmed($order));

            return 'ignored';
        }
        $this->orders->updateStatus($order, OrderStatus::Cancelled, 'customer cancelled on WhatsApp');
        $order->update(['whatsapp_reminder_at' => null]);
        $this->queue($order, 'cancelled', WhatsAppTexts::cancelled($order));

        return 'cancelled';
    }

    private function applyUpdate(Order $order, CustomerReply $reply): string
    {
        if ($order->status === OrderStatus::Cancelled) {
            $this->queue($order, 'reply', WhatsAppTexts::alreadyCancelled($order));

            return 'ignored';
        }

        $this->orders->updateStatus(
            $order,
            $order->status,
            'customer sent an update on WhatsApp',
            $reply->address,
            $reply->phone,
            $reply->city,
        );
        $order->refresh();

        // The same chat gets the order again with the new details. Replies keep coming from this chat even
        // if the phone number on the order changed.
        $this->queue($order, 'updated', WhatsAppTexts::updated($order));
        $this->queue($order, 'confirm', WhatsAppTexts::confirm());

        return 'updated';
    }

    private function rejectUpdate(Order $order, CustomerReply $reply): string
    {
        $this->queue($order, 'reply', WhatsAppTexts::updateRejected($reply->errors));

        return 'update_rejected';
    }

    private function notUnderstood(Order $order): string
    {
        $this->queue($order, 'reply', match ($order->status) {
            OrderStatus::Confirmed => WhatsAppTexts::alreadyConfirmed($order),
            OrderStatus::Cancelled => WhatsAppTexts::alreadyCancelled($order),
            default => WhatsAppTexts::notUnderstood($order),
        });

        return 'not_understood';
    }

    // ------------------------------------------------------------------ helpers

    /** The order this chat is about: its newest pending order, else its newest order. */
    private function orderForChat(string $chatId): ?Order
    {
        $ids = WhatsAppMessage::query()->where('chat_id', $chatId)->distinct()->pluck('order_id');
        if ($ids->isEmpty()) {
            return null;
        }

        return Order::query()->whereIn('id', $ids)
            ->orderByRaw('case when status = ? then 0 else 1 end', [OrderStatus::Pending->value])
            ->latest('id')
            ->first();
    }

    private function hasConversation(Order $order): bool
    {
        return $order->whatsappMessages()->exists();
    }

    /** Keeps the conversation on the chat it started on, even if the order's phone number changes. */
    private function chatFor(Order $order): string
    {
        return $order->whatsappMessages()->reorder('id')->value('chat_id') ?? self::chatIdFor($order->phone);
    }

    private function queue(Order $order, string $kind, string $body): void
    {
        $order->whatsappMessages()->create([
            'direction' => 'out', 'chat_id' => $this->chatFor($order), 'kind' => $kind, 'body' => $body, 'status' => 'queued',
        ]);
    }
}
