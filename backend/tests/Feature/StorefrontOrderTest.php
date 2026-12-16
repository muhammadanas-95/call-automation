<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Support\PakistaniPhone;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StorefrontOrderTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Ahmed Khan',
            'phone' => '0300-1234567',
            'city' => 'Lahore',
            'address' => 'House 12, Street 4, Johar Town',
            'items' => [['product_id' => 'airflow-earbuds', 'quantity' => 1]],
        ], $overrides);
    }

    public function test_it_lists_the_catalog(): void
    {
        $this->getJson('/api/storefront/products')
            ->assertOk()
            ->assertJsonCount(15, 'data')
            ->assertJsonPath('data.0.id', 'pulse-smartwatch');

        $this->getJson('/api/storefront/categories')
            ->assertOk()
            ->assertJsonPath('data.0.productCount', 4);
    }

    public function test_it_places_an_order_using_catalog_prices(): void
    {
        $response = $this->postJson('/api/storefront/orders', $this->payload([
            'items' => [
                ['product_id' => 'airflow-earbuds', 'quantity' => 1, 'price' => 1],
                ['product_id' => 'airflow-earbuds', 'quantity' => 1],
                ['product_id' => 'bifold-wallet', 'quantity' => 1],
            ],
        ]));

        $response->assertCreated()->assertJsonStructure(['data' => ['orderNumber', 'token']]);

        $order = Order::with(['items', 'events'])->sole();
        $this->assertSame('+923001234567', $order->phone);
        $this->assertSame(2799 * 2 + 1899, $order->subtotal);
        $this->assertSame(0, $order->shipping); // over the free-delivery threshold
        $this->assertCount(2, $order->items);   // duplicate lines merged
        $this->assertSame('pending', $order->status->value);
        $this->assertSame(['created', 'queued'], $order->events->pluck('type')->all());
        $this->assertSame('NR-'.(10240 + $order->id), $order->order_number);
    }

    public function test_small_orders_pay_delivery(): void
    {
        $this->postJson('/api/storefront/orders', $this->payload([
            'items' => [['product_id' => 'essential-tee', 'quantity' => 1]],
        ]))->assertCreated();

        $this->assertSame(1299 + 250, Order::sole()->total);
    }

    public function test_it_validates_the_customer_and_cart(): void
    {
        $this->postJson('/api/storefront/orders', ['name' => 'A', 'phone' => '12345', 'items' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'phone', 'city', 'address', 'items']);

        $this->postJson('/api/storefront/orders', $this->payload(['items' => [['product_id' => 'ghost', 'quantity' => 1]]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items']);

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_receipts_require_the_order_token(): void
    {
        $data = $this->postJson('/api/storefront/orders', $this->payload())->json('data');

        $this->getJson("/api/storefront/orders/{$data['orderNumber']}?token=wrong")->assertNotFound();

        $this->getJson("/api/storefront/orders/{$data['orderNumber']}?token={$data['token']}")
            ->assertOk()
            ->assertJsonPath('data.firstName', 'Ahmed')
            ->assertJsonPath('data.maskedPhone', '0300 ••• 4567')
            ->assertJsonMissingPath('data.address');
    }

    public function test_phone_normalisation(): void
    {
        $this->assertSame('+923001234567', PakistaniPhone::normalize('03001234567'));
        $this->assertSame('+923001234567', PakistaniPhone::normalize('3001234567'));
        $this->assertSame('+923001234567', PakistaniPhone::normalize('+92 300-1234567'));
        $this->assertNull(PakistaniPhone::normalize('0421234567'));
        $this->assertNull(PakistaniPhone::normalize(''));
    }
}
