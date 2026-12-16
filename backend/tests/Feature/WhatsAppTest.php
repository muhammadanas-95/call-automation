<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\WhatsAppService;
use App\Services\WhatsApp\WhatsAppTexts;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WhatsAppTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-dashboard-token';

    private const CHAT = '923001234567@c.us';

    private const API = 'https://7105.api.greenapi.com/waInstance7105000001';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        config([
            'orvello.dashboard_token' => self::TOKEN,
            'orvello.whatsapp.driver' => 'greenapi',
            'orvello.whatsapp.greenapi' => ['url' => 'https://7105.api.greenapi.com', 'instance' => '7105000001', 'token' => 'secret-token'],
        ]);
        $this->app->forgetInstance(WhatsAppService::class);
    }

    private function whatsapp(): WhatsAppService
    {
        return app(WhatsAppService::class);
    }

    private function checkout(): Order
    {
        $this->postJson('/api/storefront/orders', [
            'name' => 'Ahmed Khan',
            'phone' => '0300-1234567',
            'city' => 'Lahore',
            'address' => 'House 12, Street 4, Johar Town',
            'items' => [
                ['product_id' => 'airflow-earbuds', 'quantity' => 2],
                ['product_id' => 'bifold-wallet', 'quantity' => 1],
            ],
        ])->assertCreated();

        return Order::query()->latest('id')->firstOrFail();
    }

    /** @return list<string> */
    private function queued(Order $order): array
    {
        return $order->whatsappMessages()->where('direction', 'out')->pluck('kind')->all();
    }

    public function test_checkout_queues_the_order_address_and_update_messages(): void
    {
        Carbon::setTestNow('2026-11-11 10:00:00');
        $order = $this->checkout();

        $messages = $order->whatsappMessages()->get();
        $this->assertSame(['summary', 'confirm'], $messages->pluck('kind')->all());
        $this->assertTrue($messages->every(fn ($m) => $m->status === 'queued' && $m->chat_id === self::CHAT));

        $summary = $messages[0]->body;
        $this->assertStringContainsString("*Order {$order->order_number}*", $summary);
        $this->assertStringContainsString('1. *AirFlow TWS Earbuds*', $summary);
        $this->assertStringContainsString('2 × Rs 2,799 = Rs 5,598', $summary);
        $this->assertStringContainsString('*Total: Rs 7,497*', $summary);

        $this->assertStringContainsString('House 12, Street 4, Johar Town, Lahore', $summary);
        $this->assertStringContainsString('*1* to confirm', $messages[1]->body);
        $this->assertStringContainsString(WhatsAppTexts::UPDATE_FORMAT, $messages[1]->body);
        $this->assertStringContainsString('0300 1234567', $summary);
        $this->assertSame('2026-11-11 10:15:00', $order->whatsapp_reminder_at->format('Y-m-d H:i:s'));
    }

    public function test_nothing_is_queued_when_whatsapp_is_off(): void
    {
        config(['orvello.whatsapp.driver' => 'off']);
        $this->app->forgetInstance(WhatsAppService::class);

        $this->assertSame([], $this->queued($this->checkout()));
    }

    public function test_queued_messages_are_sent_through_green_api_in_order(): void
    {
        $sent = [];
        Http::fake(function (Request $request) use (&$sent) {
            $sent[] = $request;

            return Http::response(['idMessage' => 'BAE5'.count($sent)]);
        });
        $order = $this->checkout();

        $this->assertSame(2, $this->whatsapp()->deliverQueued());

        $this->assertSame(self::API.'/sendMessage/secret-token', $sent[0]->url());
        $this->assertSame(self::CHAT, $sent[0]['chatId']);
        $this->assertStringContainsString('🧾', $sent[0]['message']);
        $this->assertStringContainsString('*1* to confirm', $sent[1]['message']);
        $this->assertSame(['sent'], $order->whatsappMessages()->distinct()->pluck('status')->all());
    }

    public function test_a_refused_message_is_marked_failed_without_leaking_the_token(): void
    {
        Http::fake(['*' => Http::response(['message' => 'quota'], 466)]);
        $order = $this->checkout();

        $this->whatsapp()->deliverQueued();

        $failed = $order->whatsappMessages()->first();
        $this->assertSame('failed', $failed->status);
        $this->assertStringContainsString('free plan only allows 3 chats', $failed->error);
        $this->assertStringNotContainsString('secret-token', $failed->error);
    }

    public function test_a_sentence_asking_for_one_thing_is_understood(): void
    {
        foreach (['Kindly confirm my order' => 'confirmed', 'Please confirm it, thanks' => 'confirmed', 'please cancel my order' => 'cancelled', "don't cancel" => 'pending', 'confirm nahi karna' => 'pending', 'confirm or cancel?' => 'pending'] as $text => $status) {
            $order = $this->checkout();
            $this->whatsapp()->handleReply(self::CHAT, $text);
            $this->assertSame($status, $order->fresh()->status->value, "“{$text}”");
            $order->update(['status' => 'cancelled']); // so the next reply goes to the next order
        }
    }

    public function test_a_dropped_connection_is_retried_and_keeps_the_messages_in_order(): void
    {
        Carbon::setTestNow('2026-11-11 10:00:00');
        $calls = 0;
        $sent = [];
        Http::fake(function (Request $request) use (&$calls, &$sent) {
            if (++$calls === 1) {
                throw new \Illuminate\Http\Client\ConnectionException('timed out');
            }
            $sent[] = $request['message'];

            return Http::response(['idMessage' => "ID{$calls}"]);
        });
        $order = $this->checkout();

        $this->assertSame(0, $this->whatsapp()->deliverQueued());   // 1st fails; the other waits behind it
        $first = $order->whatsappMessages()->orderBy('id')->first();
        $this->assertSame(['queued', 1], [$first->status, $first->attempts]);
        $this->assertSame(0, $this->whatsapp()->deliverQueued());   // not due yet

        Carbon::setTestNow('2026-11-11 10:00:11');
        $this->assertSame(2, $this->whatsapp()->deliverQueued());
        $this->assertStringContainsString('🧾', $sent[0]);           // still summary → confirm
        $this->assertStringContainsString('*1* to confirm', $sent[1]);
        $this->assertSame(['sent'], $order->whatsappMessages()->distinct()->pluck('status')->all());
    }

    public function test_a_wrong_token_is_not_retried(): void
    {
        Http::fake(['*' => Http::response([], 401)]);
        $order = $this->checkout();

        $this->whatsapp()->deliverQueued();

        $this->assertSame('failed', $order->whatsappMessages()->orderBy('id')->value('status'));
    }

    public function test_reply_1_confirms_the_order(): void
    {
        $order = $this->checkout();

        $this->assertTrue($this->whatsapp()->handleReply(self::CHAT, '1'));

        $order->refresh();
        $this->assertSame('confirmed', $order->status->value);
        $this->assertNull($order->whatsapp_reminder_at);
        $this->assertSame('confirmed', $order->whatsappMessages()->reorder('id', 'desc')->value('kind'));
        $this->assertContains('status:confirmed', $order->events()->pluck('type')->all());
    }

    public function test_everyday_words_confirm_or_cancel(): void
    {
        foreach (['Theek hai!' => 'confirmed', 'jee haan' => 'confirmed', '👍' => 'confirmed', 'ہاں' => 'confirmed', '2' => 'cancelled', 'Cancel kar do' => 'cancelled', 'nahi' => 'cancelled'] as $text => $status) {
            $order = $this->checkout();
            $this->whatsapp()->handleReply(self::CHAT, $text);
            $this->assertSame($status, $order->fresh()->status->value, "“{$text}”");
        }
    }

    public function test_update_in_the_format_changes_the_details_and_resends_the_order(): void
    {
        $order = $this->checkout();

        $this->whatsapp()->handleReply(self::CHAT, "UPDATE\nAddress: House 7, Block C\nGulberg III\nCity: lahore cantt\nPhone: 0333 7654321");

        $order->refresh();
        $this->assertSame('House 7, Block C, Gulberg III', $order->address);
        $this->assertSame('Lahore Cantt', $order->city);
        $this->assertSame('+923337654321', $order->phone);
        $this->assertSame('pending', $order->status->value);

        $last = $order->whatsappMessages()->where('direction', 'out')->reorder('id', 'desc')->limit(2)->get()->reverse()->values();
        $this->assertSame(['updated', 'confirm'], $last->pluck('kind')->all());
        $this->assertStringContainsString('House 7, Block C, Gulberg III, Lahore Cantt', $last[0]->body);
        $this->assertStringContainsString('0333 7654321', $last[0]->body);
        // Still the chat the order started on, although the phone number changed.
        $this->assertSame(self::CHAT, $last[0]->chat_id);
    }

    public function test_only_the_lines_written_are_changed_and_template_placeholders_are_ignored(): void
    {
        $order = $this->checkout();

        $this->whatsapp()->handleReply(self::CHAT, "update\nAddress: Flat 3, Askari 11, Bedian Road\nCity: Your city\nPhone: 03XXXXXXXXX");

        $order->refresh();
        $this->assertSame('Flat 3, Askari 11, Bedian Road', $order->address);
        $this->assertSame('Lahore', $order->city);
        $this->assertSame('+923001234567', $order->phone);
    }

    public function test_a_bad_update_changes_nothing_and_explains_why(): void
    {
        $order = $this->checkout();

        $this->whatsapp()->handleReply(self::CHAT, "UPDATE\nPhone: 12345\nAddress: Lhr");

        $this->assertSame('+923001234567', $order->fresh()->phone);
        $reply = $order->whatsappMessages()->reorder('id', 'desc')->value('body');
        $this->assertStringContainsString("couldn't update", $reply);
        $this->assertStringContainsString('Phone: write a Pakistani mobile number', $reply);
        $this->assertStringContainsString('Address: write your full address', $reply);
    }

    public function test_an_address_without_the_update_format_is_not_applied(): void
    {
        $order = $this->checkout();

        $this->whatsapp()->handleReply(self::CHAT, 'mera address change kr do House 9 DHA phase 5');

        $this->assertSame('House 12, Street 4, Johar Town', $order->fresh()->address);
        $this->assertStringContainsString("didn't understand", $order->whatsappMessages()->reorder('id', 'desc')->value('body'));
    }

    public function test_messages_from_unknown_chats_are_ignored_and_not_stored(): void
    {
        $this->checkout();

        $this->assertFalse($this->whatsapp()->handleReply('923110000000@c.us', '1'));
        $this->assertSame(0, WhatsAppMessage::query()->where('chat_id', '923110000000@c.us')->count());
    }

    public function test_no_reply_sends_a_reminder_and_schedules_the_call_30_minutes_later(): void
    {
        Carbon::setTestNow('2026-11-11 10:00:00');
        $order = $this->checkout();

        Carbon::setTestNow('2026-11-11 10:14:00');
        $this->assertSame(0, $this->whatsapp()->sendDueReminders());

        Carbon::setTestNow('2026-11-11 10:15:00');
        $this->assertSame(1, $this->whatsapp()->sendDueReminders());
        $this->assertSame(0, $this->whatsapp()->sendDueReminders()); // only once

        $order->refresh();
        $this->assertSame('2026-11-11 10:45:00', $order->next_call_at->format('Y-m-d H:i:s'));
        $reminder = $order->whatsappMessages()->reorder('id', 'desc')->first();
        $this->assertSame('reminder', $reminder->kind);
        $this->assertStringContainsString('call you in *30 minutes*', $reminder->body);
        $this->assertStringContainsString('put on hold or cancelled', $reminder->body);
    }

    public function test_confirmed_orders_get_no_reminder(): void
    {
        Carbon::setTestNow('2026-11-11 10:00:00');
        $order = $this->checkout();
        $this->whatsapp()->handleReply(self::CHAT, '1');

        Carbon::setTestNow('2026-11-11 11:00:00');
        $this->assertSame(0, $this->whatsapp()->sendDueReminders());
        $this->assertNotContains('reminder', $this->queued($order));
    }

    public function test_confirming_on_the_ai_call_tells_the_customer_on_whatsapp(): void
    {
        $order = $this->checkout();

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", ['status' => 'confirmed', 'reason' => 'customer confirmed on the AI call'], [
            'Authorization' => 'Bearer '.self::TOKEN,
        ])->assertOk();

        $this->assertSame('confirmed', $order->whatsappMessages()->reorder('id', 'desc')->value('kind'));
    }

    public function test_calls_running_out_put_the_order_on_hold_and_tell_the_customer(): void
    {
        $order = $this->checkout();
        $auth = ['Authorization' => 'Bearer '.self::TOKEN, 'Accept' => 'application/json'];
        foreach (['2026-11-11 10:00:00', '2026-11-11 10:31:00', '2026-11-11 12:32:00'] as $at) {
            $start = Carbon::parse($at, 'UTC');
            $this->post("/api/dashboard/orders/{$order->id}/calls", [
                'started_at' => $start->toIso8601String(),
                'ended_at' => $start->copy()->addSeconds(20)->toIso8601String(),
                'outcome' => 'callback',
                'transcript' => '[]',
            ], $auth)->assertCreated();
        }

        $order->refresh();
        $this->assertTrue($order->isHeld());
        $this->assertSame('Not confirmed after 3 calls', $order->hold_reason);
        $this->assertSame('held', $order->whatsappMessages()->reorder('id', 'desc')->value('kind'));

        // Replying 1 to the hold message still confirms it.
        $this->whatsapp()->handleReply(self::CHAT, '1');
        $this->assertSame('confirmed', $order->fresh()->status->value);
        $this->assertFalse($order->fresh()->isHeld());
    }

    public function test_the_worker_reads_replies_from_green_api_and_acknowledges_them(): void
    {
        $order = $this->checkout();
        Http::fake([
            '*/receiveNotification/*' => Http::sequence()
                ->push(['receiptId' => 11, 'body' => ['typeWebhook' => 'outgoingMessageStatus']])
                ->push(['receiptId' => 12, 'body' => [
                    'typeWebhook' => 'incomingMessageReceived',
                    'idMessage' => 'IN1',
                    'senderData' => ['chatId' => self::CHAT],
                    'messageData' => ['typeMessage' => 'extendedTextMessage', 'extendedTextMessageData' => ['text' => 'Confirm']],
                ]])
                ->push(null),
            '*/deleteNotification/*' => Http::response(['result' => true]),
        ]);

        $this->assertSame(1, $this->whatsapp()->receive());

        $this->assertSame('confirmed', $order->fresh()->status->value);
        Http::assertSent(fn (Request $r) => $r->method() === 'DELETE' && str_ends_with($r->url(), '/deleteNotification/secret-token/11'));
        Http::assertSent(fn (Request $r) => $r->method() === 'DELETE' && str_ends_with($r->url(), '/deleteNotification/secret-token/12'));
    }

    public function test_dashboard_shows_the_conversation_and_the_bell_shows_replies(): void
    {
        $order = $this->checkout();
        $this->whatsapp()->handleReply(self::CHAT, '1');
        $auth = ['Authorization' => 'Bearer '.self::TOKEN];

        $chat = $this->getJson("/api/dashboard/orders/{$order->id}", $auth)->assertOk()->json('data.whatsapp');
        $this->assertSame(['out', 'out', 'in', 'out'], array_column($chat, 'direction'));
        $this->assertSame('1', $chat[2]['body']);

        $this->getJson('/api/dashboard/notifications', $auth)
            ->assertJsonPath('data.0.kind', 'whatsapp')
            ->assertJsonPath('data.0.outcome', 'confirmed');
    }
}
