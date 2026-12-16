<?php

namespace App\Services\WhatsApp;

/**
 * One notification from the provider. Only a text message from a person has $chatId and $text; anything
 * else (delivery receipts, our own outgoing messages, group chats, images) has $text = null and is skipped.
 */
final class IncomingMessage
{
    public function __construct(
        public readonly string $receiptId,
        public readonly ?string $chatId = null,
        public readonly ?string $text = null,
        public readonly ?string $providerMessageId = null,
    ) {}

    public function isText(): bool
    {
        return $this->chatId !== null && $this->text !== null;
    }
}
