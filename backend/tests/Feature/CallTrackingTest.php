<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Services\OrderService;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CallTrackingTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-dashboard-token';

    protected function setUp(): void
    {
        parent::setUp();
        config(['orvello.dashboard_token' => self::TOKEN]);
        $this->seed(CatalogSeeder::class);
        Storage::fake('local');
    }

    private function auth(): array
    {
        return ['Authorization' => 'Bearer '.self::TOKEN, 'Accept' => 'application/json'];
    }

    private function placeOrder(string $phone = '+923217654321'): Order
    {
        return app(OrderService::class)->place(
            ['name' => 'Ali Hassan', 'phone' => $phone, 'city' => 'Sargodha', 'address' => 'Main Road, Zafar Colony', 'notes' => null],
            [['product_id' => 'silk-saree', 'quantity' => 1]],
        );
    }

    private function reportCall(Order $order, ?string $outcome, ?UploadedFile $recording = null, string $at = '2026-11-11 10:00:00')
    {
        $start = Carbon::parse($at, 'UTC');

        return $this->post("/api/dashboard/orders/{$order->id}/calls", array_filter([
            'started_at' => $start->toIso8601String(),
            'ended_at' => $start->copy()->addSeconds(42)->toIso8601String(),
            'outcome' => $outcome,
            'language' => 'ur',
            'transcript' => json_encode([['role' => 'agent', 'text' => 'Hi Ali'], ['role' => 'customer', 'text' => 'جی ہاں']]),
            'recording' => $recording,
        ], fn ($v) => $v !== null), $this->auth());
    }

    public function test_a_call_is_stored_with_its_recording_and_transcript(): void
    {
        $order = $this->placeOrder();
        $wav = UploadedFile::fake()->createWithContent('call.wav', "RIFF\x24\x00\x00\x00WAVEfmt ".str_repeat("\x00", 28));

        $this->reportCall($order, 'confirmed', $wav)->assertCreated()->assertJsonPath('data.nextCallAt', null);

        $data = $this->getJson("/api/dashboard/orders/{$order->id}", $this->auth())->assertOk()->json('data');
        $this->assertSame(1, $data['callAttempts']);
        $this->assertSame(42, $data['calls'][0]['duration']);
        $this->assertSame('جی ہاں', $data['calls'][0]['transcript'][1]['text']);
        $this->assertTrue($data['calls'][0]['hasRecording']);

        $this->get("/api/dashboard/calls/{$data['calls'][0]['id']}/recording", $this->auth())
            ->assertOk()->assertHeader('Content-Type', 'audio/wav');
        $this->get("/api/dashboard/calls/{$data['calls'][0]['id']}/recording")->assertUnauthorized();
    }

    public function test_undecided_calls_are_retried_after_30_minutes_then_2_hours_then_stop(): void
    {
        $order = $this->placeOrder();

        $this->reportCall($order, 'unreachable', at: '2026-11-11 10:00:00')
            ->assertJsonPath('data.nextCallAt', '2026-11-11T10:30:42+00:00');
        $this->reportCall($order, 'callback', at: '2026-11-11 10:31:00')
            ->assertJsonPath('data.nextCallAt', '2026-11-11T12:31:42+00:00');
        $this->reportCall($order, null, at: '2026-11-11 12:32:00')
            ->assertJsonPath('data.nextCallAt', null);

        $types = $order->fresh()->events->pluck('type')->all();
        $this->assertSame(2, count(array_keys($types, 'call:scheduled')));
        $this->assertContains('call:exhausted', $types);
        $this->assertSame(3, $order->fresh()->call_attempts);
    }

    public function test_due_queue_lists_orders_whose_retry_is_due(): void
    {
        $order = $this->placeOrder();
        $this->reportCall($order, 'unreachable', at: now()->subHour()->toDateTimeString());

        $this->getJson('/api/dashboard/orders?queue=due', $this->auth())
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $order->id);
    }

    public function test_confirming_clears_the_retry_schedule(): void
    {
        $order = $this->placeOrder();
        $this->reportCall($order, 'unreachable');
        $this->patchJson("/api/dashboard/orders/{$order->id}/status", ['status' => 'confirmed'], $this->auth())->assertOk();

        $this->assertNull($order->fresh()->next_call_at);
    }

    public function test_customer_with_three_failed_orders_gets_new_orders_put_on_hold(): void
    {
        foreach (range(1, 3) as $i) {
            $failed = $this->placeOrder();
            $this->patchJson("/api/dashboard/orders/{$failed->id}/status", ['status' => 'cancelled'], $this->auth());
        }

        $held = $this->placeOrder();
        $this->assertTrue($held->isHeld());
        $this->assertStringContainsString('3 earlier orders failed', $held->hold_reason);
        $this->assertSame('held', $held->events->last()->type);

        // Someone else's order is not affected.
        $this->assertFalse($this->placeOrder('+923001112233')->isHeld());

        $this->postJson("/api/dashboard/orders/{$held->id}/release", [], $this->auth())
            ->assertOk()->assertJsonPath('data.held', false);
    }

    public function test_blocking_holds_open_orders_and_future_ones(): void
    {
        $open = $this->placeOrder();

        $this->postJson('/api/dashboard/customers/923217654321/block', ['reason' => 'Fake orders'], $this->auth())
            ->assertOk()->assertJsonPath('data.blocked', true);
        $this->assertTrue($open->fresh()->isHeld());
        $this->assertTrue($this->placeOrder()->isHeld());

        $this->deleteJson('/api/dashboard/customers/923217654321/block', [], $this->auth())->assertJsonPath('data.blocked', false);
        $this->assertFalse($this->placeOrder()->isHeld());
    }

    public function test_customer_list_and_profile(): void
    {
        $first = $this->placeOrder();
        $this->patchJson("/api/dashboard/orders/{$first->id}/status", ['status' => 'confirmed'], $this->auth());
        $second = $this->placeOrder();
        $this->reportCall($second, 'unreachable');
        $this->placeOrder('+923001112233');

        $this->getJson('/api/dashboard/customers', $this->auth())
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.phone', '+923001112233');
        $this->getJson('/api/dashboard/customers?filter=repeat', $this->auth())
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.orders', 2)->assertJsonPath('data.0.confirmed', 1);

        $this->getJson('/api/dashboard/customers/923217654321', $this->auth())
            ->assertOk()
            ->assertJsonPath('data.name', 'Ali Hassan')
            ->assertJsonCount(2, 'data.orders')
            ->assertJsonCount(1, 'data.calls')
            ->assertJsonPath('data.summary.confirmed', 1);
        $this->getJson('/api/dashboard/customers/12345', $this->auth())->assertNotFound();
    }

    public function test_order_detail_includes_the_customers_earlier_history(): void
    {
        $first = $this->placeOrder();
        $this->patchJson("/api/dashboard/orders/{$first->id}/status", ['status' => 'confirmed'], $this->auth());
        $second = $this->placeOrder();

        $this->getJson("/api/dashboard/orders/{$second->id}", $this->auth())
            ->assertJsonPath('customer.orders', 1)
            ->assertJsonPath('customer.confirmed', 1)
            ->assertJsonPath('customer.risky', false);
    }

    public function test_analytics_report(): void
    {
        Carbon::setTestNow('2026-11-11 12:00:00');
        $a = $this->placeOrder();
        $this->reportCall($a, 'unreachable', at: '2026-11-11 05:00:00'); // 10:00 in Pakistan
        $this->reportCall($a, 'confirmed', at: '2026-11-11 06:00:00');
        $this->patchJson("/api/dashboard/orders/{$a->id}/status", ['status' => 'confirmed'], $this->auth());
        $b = $this->placeOrder('+923001112233');
        $this->reportCall($b, 'cancelled', at: '2026-11-11 06:10:00');
        $this->patchJson("/api/dashboard/orders/{$b->id}/status", ['status' => 'cancelled'], $this->auth());

        $data = $this->getJson('/api/dashboard/analytics?days=7', $this->auth())->assertOk()->json('data');

        $this->assertCount(7, $data['daily']);
        $this->assertSame(50, $data['orders']['confirmationRate']);
        $this->assertSame(3, $data['calls']['total']);
        $this->assertSame(42, $data['calls']['avgDuration']);
        $this->assertSame(2, $data['calls']['ordersCalled']);
        $this->assertSame(50, $data['calls']['firstCallResolution']); // b settled on call 1, a needed 2
        $this->assertEquals(1.5, $data['calls']['avgAttemptsToDecide']);
        $this->assertSame(['calls' => 1, 'decided' => 0], array_slice($data['calls']['byHour'][10], 1));
        $this->assertSame(2, $data['calls']['byHour'][11]['decided']);
        $this->getJson('/api/dashboard/analytics?days=12', $this->auth())->assertUnprocessable();
    }
}
