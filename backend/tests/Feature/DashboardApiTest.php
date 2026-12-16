<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Services\OrderService;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardApiTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-dashboard-token';

    protected function setUp(): void
    {
        parent::setUp();
        config(['orvello.dashboard_token' => self::TOKEN]);
        $this->seed(CatalogSeeder::class);
    }

    private function auth(): array
    {
        return ['Authorization' => 'Bearer '.self::TOKEN];
    }

    private function placeOrder(string $name = 'Fatima Bibi', string $city = 'Karachi'): Order
    {
        return app(OrderService::class)->place(
            ['name' => $name, 'phone' => '+923217654321', 'city' => $city, 'address' => 'Flat 5, Block 13-D, Gulshan', 'notes' => null],
            [['product_id' => 'silk-saree', 'quantity' => 1]],
        );
    }

    public function test_dashboard_requires_the_bearer_token(): void
    {
        $this->getJson('/api/dashboard/orders')->assertUnauthorized();
        $this->getJson('/api/dashboard/orders', ['Authorization' => 'Bearer nope'])->assertUnauthorized();
    }

    public function test_it_lists_filters_and_searches_orders(): void
    {
        $this->placeOrder('Fatima Bibi', 'Karachi');
        $lahore = $this->placeOrder('Usman Raza', 'Lahore');
        app(OrderService::class)->updateStatus($lahore, OrderStatus::Confirmed, 'test');

        $this->getJson('/api/dashboard/orders', $this->auth())->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/dashboard/orders?status=confirmed', $this->auth())
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.customerName', 'Usman Raza');
        $this->getJson('/api/dashboard/orders?q=karachi', $this->auth())
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.city', 'Karachi');
        $this->getJson('/api/dashboard/orders?q=0321%20765', $this->auth())->assertJsonCount(2, 'data');
    }

    public function test_it_updates_status_and_records_an_event(): void
    {
        $order = $this->placeOrder();

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", ['status' => 'cancelled'], $this->auth())
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.events.2.type', 'status:cancelled');

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", ['status' => 'shipped'], $this->auth())
            ->assertUnprocessable();
    }

    public function test_status_update_can_carry_a_new_address(): void
    {
        $order = $this->placeOrder();

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", [
            'status' => 'confirmed',
            'reason' => 'customer confirmed on an AI call',
            'address' => 'House 99, Street 1, Clifton Block 5',
        ], $this->auth())
            ->assertOk()
            ->assertJsonPath('data.address', 'House 99, Street 1, Clifton Block 5')
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertSame(
            ['created', 'queued', 'address:updated', 'status:confirmed'],
            $order->fresh()->events->pluck('type')->all(),
        );
    }

    public function test_status_update_can_carry_a_new_contact_number(): void
    {
        $order = $this->placeOrder();

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", [
            'status' => 'confirmed',
            'reason' => 'customer confirmed on an AI call',
            'phone' => '0333 1234567',
        ], $this->auth())
            ->assertOk()
            ->assertJsonPath('data.phone', '+923331234567');

        $event = $order->fresh()->events->firstWhere('type', 'contact:updated');
        $this->assertSame(['from' => '+923217654321', 'to' => '+923331234567'], $event->meta);

        $this->patchJson("/api/dashboard/orders/{$order->id}/status", [
            'status' => 'confirmed',
            'phone' => '12345',
        ], $this->auth())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('phone');
    }

    public function test_notifications_list_finished_calls_and_new_orders_newest_first(): void
    {
        $order = $this->placeOrder('Ali Hassan');
        $this->postJson("/api/dashboard/orders/{$order->id}/events", [
            'type' => 'call:ended',
            'message' => 'AI call ended after 12s — customer confirmed the order',
            'meta' => ['outcome' => 'confirmed'],
        ], $this->auth())->assertCreated();

        $this->getJson('/api/dashboard/notifications', $this->auth())
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.kind', 'call')
            ->assertJsonPath('data.0.outcome', 'confirmed')
            ->assertJsonPath('data.0.customerName', 'Ali Hassan')
            ->assertJsonPath('data.1.kind', 'order');

        $this->getJson('/api/dashboard/notifications')->assertUnauthorized();
    }

    public function test_integrations_can_log_call_events(): void
    {
        $order = $this->placeOrder();

        $this->postJson("/api/dashboard/orders/{$order->id}/events", [
            'type' => 'call:ended',
            'message' => 'AI call ended after 42s — customer confirmed the order',
            'meta' => ['outcome' => 'confirmed', 'transcript' => [['role' => 'agent', 'text' => 'السلام علیکم']]],
        ], $this->auth())->assertCreated();

        $this->assertDatabaseHas('order_events', ['order_id' => $order->id, 'type' => 'call:ended']);

        // Status changes must go through the status endpoint, not raw events.
        $this->postJson("/api/dashboard/orders/{$order->id}/events", [
            'type' => 'status:confirmed', 'message' => 'sneaky',
        ], $this->auth())->assertUnprocessable();
    }

    public function test_overview_returns_kpis_and_a_daily_series(): void
    {
        $this->placeOrder();
        $confirmed = $this->placeOrder();
        app(OrderService::class)->updateStatus($confirmed, OrderStatus::Confirmed, 'test');

        $this->getJson('/api/dashboard/overview?days=7', $this->auth())
            ->assertOk()
            ->assertJsonPath('data.stats.total', 2)
            ->assertJsonPath('data.stats.confirmed', 1)
            ->assertJsonPath('data.stats.confirmationRate', 100)
            ->assertJsonCount(7, 'data.daily')
            ->assertJsonPath('data.daily.6.orders', 2)
            ->assertJsonPath('data.cities.0.city', 'Karachi');
    }
}
