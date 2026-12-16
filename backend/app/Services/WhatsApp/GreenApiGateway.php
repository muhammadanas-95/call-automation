<?php

namespace App\Services\WhatsApp;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * GREEN-API (green-api.com): drives a normal WhatsApp account linked like WhatsApp Web. Unofficial — use a
 * spare number, not the store's main one. Incoming messages are fetched from its notification queue, so no
 * public webhook URL is needed.
 *
 * The token is part of every URL, so errors are worded here and never include the URL.
 */
final class GreenApiGateway implements WhatsAppGateway
{
    public function __construct(
        private readonly string $url,
        private readonly string $instance,
        private readonly string $token,
    ) {}

    public function send(string $chatId, string $text): string
    {
        $response = $this->call(fn (PendingRequest $http) => $http->post($this->endpoint('sendMessage'), [
            'chatId' => $chatId,
            'message' => $text,
        ]), 'send the message');

        $id = $response->json('idMessage');
        if (! is_string($id) || $id === '') {
            throw new WhatsAppException('GREEN-API did not return a message id');
        }

        return $id;
    }

    public function nextIncoming(): ?IncomingMessage
    {
        // Long-polls for up to 5 s, then answers "null" when nothing arrived.
        $response = $this->call(
            fn (PendingRequest $http) => $http->timeout(15)->get($this->endpoint('receiveNotification'), ['receiveTimeout' => 5]),
            'read incoming messages',
        );

        $data = $response->json();
        if (! is_array($data) || ! isset($data['receiptId'])) {
            return null;
        }

        $body = is_array($data['body'] ?? null) ? $data['body'] : [];
        $receipt = (string) $data['receiptId'];
        $chatId = $body['senderData']['chatId'] ?? null;

        // Only a text message a person sent us in a one-to-one chat.
        if (($body['typeWebhook'] ?? null) !== 'incomingMessageReceived' || ! is_string($chatId) || ! str_ends_with($chatId, '@c.us')) {
            return new IncomingMessage($receipt);
        }

        $message = $body['messageData'] ?? [];
        $text = $message['textMessageData']['textMessage']
            ?? $message['extendedTextMessageData']['text']   // a reply that quotes our message, or text with a link
            ?? null;

        return new IncomingMessage(
            $receipt,
            $chatId,
            is_string($text) ? $text : null,
            is_string($body['idMessage'] ?? null) ? $body['idMessage'] : null,
        );
    }

    public function acknowledge(IncomingMessage $message): void
    {
        $this->call(
            fn (PendingRequest $http) => $http->delete($this->endpoint('deleteNotification').'/'.rawurlencode($message->receiptId)),
            'clear a handled notification',
        );
    }

    private function endpoint(string $method): string
    {
        return "{$this->url}/waInstance{$this->instance}/{$method}/{$this->token}";
    }

    /** @param  callable(PendingRequest): Response  $request */
    private function call(callable $request, string $what): Response
    {
        try {
            $response = $request(Http::acceptJson()->asJson()->timeout(20));
        } catch (ConnectionException) {
            throw new WhatsAppException("Could not reach GREEN-API to {$what}", retryable: true);
        }

        if ($response->failed()) {
            $reason = match ($response->status()) {
                401, 403 => 'the instance id or token is wrong',
                466 => 'the free plan only allows 3 chats — this number is not one of them',
                429 => 'too many requests, slow down',
                default => 'HTTP '.$response->status(),
            };
            // Rate limits and server errors pass; a wrong token or the chat quota won't fix itself.
            throw new WhatsAppException("GREEN-API could not {$what}: {$reason}", retryable: $response->status() === 429 || $response->serverError());
        }

        return $response;
    }
}
