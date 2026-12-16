<?php

namespace App\Services\WhatsApp;

/** A WhatsApp provider: GREEN-API today, Meta's Cloud API later — the rest of the app doesn't care which. */
interface WhatsAppGateway
{
    /**
     * Sends a text message and returns the provider's message id.
     *
     * @throws WhatsAppException when the provider refuses or can't be reached
     */
    public function send(string $chatId, string $text): string;

    /** The next unread notification from the provider, or null when there is none right now. */
    public function nextIncoming(): ?IncomingMessage;

    /** Tells the provider a notification was handled so it isn't delivered again. */
    public function acknowledge(IncomingMessage $message): void;
}
