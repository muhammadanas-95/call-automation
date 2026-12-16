<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\Product;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderService
{
    public function __construct(private readonly CustomerService $customers) {}

    public function shippingFor(int $subtotal): int
    {
        $free = (int) config('orvello.shipping.free_from');

        return $subtotal === 0 || $subtotal >= $free ? 0 : (int) config('orvello.shipping.fee');
    }

    /**
     * Places a COD order. Prices always come from the catalog — never from the client.
     *
     * @param  array{name:string, phone:string, city:string, address:string, notes?:?string}  $customer
     * @param  list<array{product_id:string, quantity:int}>  $lines
     * @param  array{created_at?:CarbonInterface, status?:OrderStatus, status_at?:CarbonInterface, status_reason?:string, source?:string}  $options
     */
    public function place(array $customer, array $lines, array $options = []): Order
    {
        $max = (int) config('orvello.orders.max_quantity_per_item');

        // Merge duplicate lines for the same product.
        $quantities = [];
        foreach ($lines as $line) {
            $slug = (string) $line['product_id'];
            $quantities[$slug] = min($max, ($quantities[$slug] ?? 0) + (int) $line['quantity']);
        }

        $products = Product::active()->whereIn('slug', array_keys($quantities))->get()->keyBy('slug');
        $missing = array_diff(array_keys($quantities), $products->keys()->all());
        if ($missing !== []) {
            throw ValidationException::withMessages([
                'items' => 'Some items in your cart are no longer available.',
            ]);
        }

        // Orders from blocked or repeatedly-failing customers wait for the merchant instead of being called.
        $holdReason = ($options['status'] ?? OrderStatus::Pending) === OrderStatus::Pending
            ? $this->customers->holdReasonFor($customer['phone'])
            : null;

        return DB::transaction(function () use ($customer, $quantities, $products, $options, $holdReason) {
            $items = [];
            $subtotal = 0;
            foreach ($quantities as $slug => $qty) {
                /** @var Product $product */
                $product = $products[$slug];
                $lineTotal = $product->price * $qty;
                $subtotal += $lineTotal;
                $items[] = [
                    'product_id' => $product->id,
                    'product_slug' => $product->slug,
                    'product_name' => $product->name,
                    'product_image' => $product->image,
                    'unit_price' => $product->price,
                    'quantity' => $qty,
                    'line_total' => $lineTotal,
                ];
            }

            $shipping = $this->shippingFor($subtotal);
            $status = $options['status'] ?? OrderStatus::Pending;
            $createdAt = $options['created_at'] ?? now();
            $statusAt = $status === OrderStatus::Pending ? null : ($options['status_at'] ?? $createdAt);

            $order = new Order([
                'customer_name' => $customer['name'],
                'phone' => $customer['phone'],
                'city' => $customer['city'],
                'address' => $customer['address'],
                'notes' => $customer['notes'] ?? null,
                'subtotal' => $subtotal,
                'shipping' => $shipping,
                'total' => $subtotal + $shipping,
                'payment_method' => 'cod',
                'status' => $status,
                'source' => $options['source'] ?? 'storefront',
                'status_changed_at' => $statusAt,
                'held_at' => $holdReason ? $createdAt : null,
                'hold_reason' => $holdReason,
            ]);
            $order->created_at = $createdAt;
            $order->updated_at = $statusAt ?? $createdAt;
            $order->save();

            $order->order_number = config('orvello.orders.number_prefix').($order->id + (int) config('orvello.orders.number_offset'));
            $order->saveQuietly();

            $order->items()->createMany($items);

            $units = array_sum($quantities);
            $order->events()->create([
                'type' => 'created',
                'message' => "Order placed via storefront · Cash on Delivery · {$units} item".($units > 1 ? 's' : ''),
                'created_at' => $createdAt,
            ]);
            $order->events()->create($holdReason ? [
                'type' => 'held',
                'message' => "On hold — {$holdReason}",
                'created_at' => $createdAt,
            ] : [
                'type' => 'queued',
                'message' => 'Added to the confirmation queue',
                'created_at' => $createdAt,
            ]);

            if ($status !== OrderStatus::Pending) {
                $order->events()->create([
                    'type' => 'status:'.$status->value,
                    'message' => "Marked {$status->label()} — ".($options['status_reason'] ?? 'updated'),
                    'created_at' => $statusAt,
                ]);
            }

            return $order->load(['items', 'events']);
        });
    }

    public function updateStatus(
        Order $order,
        OrderStatus $status,
        string $reason,
        ?string $newAddress = null,
        ?string $newPhone = null,
        ?string $newCity = null,
    ): Order {
        $newAddress = $newAddress !== null ? trim($newAddress) : null;
        $newCity = $newCity !== null ? trim($newCity) : null;
        $addressChanged = $newAddress && $newAddress !== $order->address;
        $cityChanged = $newCity && $newCity !== $order->city;
        $phoneChanged = $newPhone && $newPhone !== $order->phone;

        if ($order->status === $status && ! $addressChanged && ! $cityChanged && ! $phoneChanged) {
            return $order->load(['items', 'events']);
        }

        return DB::transaction(function () use ($order, $status, $reason, $newAddress, $addressChanged, $newCity, $cityChanged, $newPhone, $phoneChanged) {
            if ($phoneChanged) {
                $old = $order->phone;
                $order->update(['phone' => $newPhone]);
                $order->events()->create([
                    'type' => 'contact:updated',
                    'message' => "Contact number updated — {$reason}",
                    'meta' => ['from' => $old, 'to' => $newPhone],
                    'created_at' => now(),
                ]);
            }

            if ($addressChanged || $cityChanged) {
                $old = "{$order->address}, {$order->city}";
                $order->update(array_filter(['address' => $addressChanged ? $newAddress : null, 'city' => $cityChanged ? $newCity : null]));
                $order->events()->create([
                    'type' => 'address:updated',
                    'message' => "Delivery address updated — {$reason}",
                    'meta' => ['from' => $old, 'to' => "{$order->address}, {$order->city}"],
                    'created_at' => now(),
                ]);
            }

            if ($order->status !== $status) {
                $previous = $order->status;
                $order->update([
                    'status' => $status,
                    'status_changed_at' => now(),
                    // A decided order needs no more calls (and no hold).
                    'next_call_at' => $status === OrderStatus::Pending ? $order->next_call_at : null,
                    'held_at' => $status === OrderStatus::Pending ? $order->held_at : null,
                ]);
                $order->events()->create([
                    'type' => 'status:'.$status->value,
                    'message' => "Marked {$status->label()} — {$reason}",
                    'meta' => ['from' => $previous->value, 'to' => $status->value],
                    'created_at' => now(),
                ]);
            }

            return $order->load(['items', 'events']);
        });
    }

    /** Takes an order off hold so it can be called; the customer flag stays on their profile. */
    public function release(Order $order, string $by = 'released from the dashboard'): Order
    {
        if ($order->isHeld()) {
            DB::transaction(function () use ($order, $by) {
                $order->update(['held_at' => null, 'hold_reason' => null]);
                $order->events()->create(['type' => 'released', 'message' => "Hold removed — {$by}", 'created_at' => now()]);
            });
        }

        return $order->load(['items', 'events']);
    }
}
