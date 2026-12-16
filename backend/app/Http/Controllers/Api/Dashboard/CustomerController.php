<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Models\BlockedCustomer;
use App\Models\Call;
use App\Models\Order;
use App\Services\CustomerService;
use App\Support\Iso;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function __construct(private readonly CustomerService $customers) {}

    /** "923001234567" in the URL → "+923001234567" as stored. */
    private function phone(string $digits): string
    {
        abort_unless(preg_match('/^923\d{9}$/', $digits) === 1, 404, 'Unknown customer.');

        return '+'.$digits;
    }

    /** GET /api/dashboard/customers?q=&filter=flagged|repeat */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'filter' => ['nullable', 'in:flagged,repeat'],
        ]);

        return response()->json(['data' => $this->customers->list($f['q'] ?? null, $f['filter'] ?? null)]);
    }

    /** GET /api/dashboard/customers/{phone} — profile: totals, every order and every call. */
    public function show(string $phone): JsonResponse
    {
        $phone = $this->phone($phone);
        $orders = Order::query()->where('phone', $phone)->with('items')->latest('id')->get();
        abort_if($orders->isEmpty(), 404, 'Unknown customer.');

        $calls = Call::query()->whereIn('order_id', $orders->pluck('id'))->latest('started_at')->limit(50)->get();
        $numbers = $orders->pluck('order_number', 'id');

        return response()->json(['data' => [
            'phone' => $phone,
            'name' => $orders->first()->customer_name,
            'city' => $orders->first()->city,
            'address' => $orders->first()->address,
            'firstOrderAt' => Iso::format($orders->last()->created_at),
            'summary' => $this->customers->summary($phone),
            'orders' => $orders->map(fn (Order $o) => [
                'id' => $o->id,
                'orderNumber' => $o->order_number,
                'status' => $o->status->value,
                'total' => $o->total,
                'items' => $o->itemCount(),
                'createdAt' => Iso::format($o->created_at),
                'callAttempts' => $o->call_attempts,
                'held' => $o->isHeld(),
            ])->values(),
            'calls' => $calls->map(fn (Call $c) => [
                'id' => $c->id,
                'orderId' => $c->order_id,
                'orderNumber' => $numbers[$c->order_id] ?? '',
                'startedAt' => Iso::format($c->started_at),
                'duration' => $c->duration,
                'outcome' => $c->outcome,
                'hasRecording' => $c->recording_path !== null,
            ])->values(),
        ]]);
    }

    /** POST /api/dashboard/customers/{phone}/block {reason} — blocks the customer and holds their open orders. */
    public function block(Request $request, string $phone): JsonResponse
    {
        $phone = $this->phone($phone);
        $reason = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:200']])['reason'];

        DB::transaction(function () use ($phone, $reason) {
            BlockedCustomer::query()->updateOrCreate(['phone' => $phone], ['reason' => $reason]);
            $open = Order::query()->where('phone', $phone)->where('status', OrderStatus::Pending->value)->whereNull('held_at')->get();
            foreach ($open as $order) {
                $order->update(['held_at' => now(), 'hold_reason' => "Customer is blocked: {$reason}", 'next_call_at' => null]);
                $order->events()->create(['type' => 'held', 'message' => "On hold — customer blocked: {$reason}", 'created_at' => now()]);
            }
        });

        return response()->json(['data' => $this->customers->summary($phone)]);
    }

    /** DELETE /api/dashboard/customers/{phone}/block — unblocks (held orders stay held until released). */
    public function unblock(string $phone): JsonResponse
    {
        $phone = $this->phone($phone);
        BlockedCustomer::query()->where('phone', $phone)->delete();

        return response()->json(['data' => $this->customers->summary($phone)]);
    }
}
