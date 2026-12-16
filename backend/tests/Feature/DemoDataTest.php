<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Models\BlockedCustomer;
use App\Models\Call;
use App\Models\Order;
use App\Services\OrderService;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DemoDataTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-dashboard-token';

    protected function setUp(): void
    {
        parent::setUp();
        config(['orvello.dashboard_token' => self::TOKEN]);
    }

    public function test_the_demo_seeder_covers_every_state_the_dashboard_shows(): void
    {
        $this->seed(DemoSeeder::class);

        $orders = Order::query()->get();
        $this->assertCount(36, $orders);
        $this->assertTrue($orders->every(fn (Order $o) => $o->source === DemoSeeder::SOURCE));
        $this->assertFalse($orders->contains(fn (Order $o) => $o->created_at->isFuture()));

        // Confirmed, cancelled and pending orders, with a healthy confirmation rate.
        $confirmed = $orders->where('status', OrderStatus::Confirmed)->count();
        $cancelled = $orders->where('status', OrderStatus::Cancelled)->count();
        $this->assertGreaterThan($cancelled, $confirmed);
        $this->assertGreaterThan(0, $cancelled);

        // Both risk paths put today's order on hold.
        $held = $orders->filter->isHeld()->pluck('hold_reason', 'phone');
        $this->assertStringContainsString('flagged', $held[DemoSeeder::phone(14)]);
        $this->assertStringContainsString('blocked', $held[DemoSeeder::phone(15)]);
        $this->assertTrue(BlockedCustomer::query()->where('phone', DemoSeeder::phone(15))->exists());

        // A retry that is due now, one scheduled for later, and one that ran out of attempts.
        $pending = $orders->where('status', OrderStatus::Pending);
        $this->assertSame(1, $pending->filter(fn (Order $o) => $o->next_call_at?->isPast())->count());
        $this->assertSame(1, $pending->filter(fn (Order $o) => $o->next_call_at?->isFuture())->count());
        $this->assertSame(1, $pending->where('call_attempts', 3)->count());
        // Fresh orders nobody has called: these are the ones a live call is shown on.
        $this->assertSame(3, $pending->filter(fn (Order $o) => ! $o->isHeld() && $o->call_attempts === 0)->count());

        // Every call has a two-sided transcript in the language it was held in.
        $calls = Call::query()->get();
        $this->assertGreaterThan(25, $calls->count());
        $this->assertFalse($calls->contains(fn (Call $c) => $c->ended_at->isFuture()));
        $urdu = $calls->firstWhere('language', 'ur');
        $this->assertStringStartsWith('السلام علیکم', $urdu->transcript[0]['text']);
        $this->assertSame('agent', $calls->first()->transcript[0]['role']);
    }

    public function test_demo_reset_replaces_demo_data_and_keeps_real_orders(): void
    {
        $this->seed(CatalogSeeder::class);
        $real = app(OrderService::class)->place(
            ['name' => 'Fatima Bibi', 'phone' => '+923217654321', 'city' => 'Karachi', 'address' => 'Flat 5, Gulshan', 'notes' => null],
            [['product_id' => 'silk-saree', 'quantity' => 1]],
        );
        $this->seed(DemoSeeder::class);

        $this->artisan('demo:reset')->assertSuccessful();

        $this->assertSame(36, Order::query()->where('source', DemoSeeder::SOURCE)->count());
        $this->assertTrue(Order::query()->whereKey($real->id)->exists());
        $this->assertSame(1, BlockedCustomer::query()->count());

        $this->artisan('demo:reset', ['--all' => true])->assertSuccessful();
        $this->assertFalse(Order::query()->whereKey($real->id)->exists());
        $this->assertSame(36, Order::query()->count());
    }

    public function test_analytics_reports_what_the_calls_saved(): void
    {
        $this->seed(DemoSeeder::class);
        config(['orvello.roi.return_cost_per_parcel' => 400]);

        $savings = $this->getJson('/api/dashboard/analytics?days=30', ['Authorization' => 'Bearer '.self::TOKEN])
            ->assertOk()
            ->json('data.savings');

        $cancelled = Order::query()->where('status', OrderStatus::Cancelled->value)->count();
        $this->assertSame($cancelled, $savings['cancelledBeforeShipping']);
        $this->assertSame($cancelled * 400, $savings['returnShippingSaved']);
        $this->assertSame(2, $savings['ordersHeld']);
        $this->assertGreaterThan(0, $savings['callMinutes']);
    }
}
