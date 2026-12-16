<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Dashboard\StoreCallRequest;
use App\Http\Requests\Dashboard\StoreOrderEventRequest;
use App\Http\Requests\Dashboard\UpdateOrderStatusRequest;
use App\Http\Resources\OrderResource;
use App\Models\Call;
use App\Models\Order;
use App\Services\CallService;
use App\Services\CustomerService;
use App\Services\OrderService;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    public function __construct(
        private readonly OrderService $orders,
        private readonly CallService $calls,
        private readonly CustomerService $customers,
        private readonly WhatsAppService $whatsapp,
    ) {}

    /** GET /api/dashboard/orders?status=&q=&limit= */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(OrderStatus::class)],
            'q' => ['nullable', 'string', 'max:100'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
            'queue' => ['nullable', 'in:due,held'],  // due = a retry call is due now, held = on fraud hold
        ]);

        $orders = Order::query()
            ->with('items')
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->search($filters['q'] ?? null)
            ->when(($filters['queue'] ?? null) === 'due', fn ($q) => $q
                ->where('status', OrderStatus::Pending->value)->whereNull('held_at')
                ->whereNotNull('next_call_at')->where('next_call_at', '<=', now())
                ->reorder('next_call_at'))
            ->when(($filters['queue'] ?? null) === 'held', fn ($q) => $q->whereNotNull('held_at'))
            ->latest('id')
            ->limit($filters['limit'] ?? 100)
            ->get();

        return OrderResource::collection($orders);
    }

    /** GET /api/dashboard/orders/{order} */
    public function show(Order $order): OrderResource
    {
        return (new OrderResource($order->load(['items', 'events', 'calls', 'whatsappMessages'])))
            ->additional(['customer' => $this->customers->summary($order->phone, $order->id)]);
    }

    /** PATCH /api/dashboard/orders/{order}/status */
    public function updateStatus(UpdateOrderStatusRequest $request, Order $order): OrderResource
    {
        $before = $order->status;
        $order = $this->orders->updateStatus(
            $order,
            $request->status(),
            $request->validated('reason') ?? 'updated manually from the dashboard',
            $request->validated('address'),
            $request->validated('phone'),
        );

        // Confirmed on the AI call or by the merchant: the customer hears about it in their WhatsApp chat too.
        if ($order->status !== $before) {
            $this->whatsapp->statusChanged($order);
        }

        return new OrderResource($order);
    }

    /** POST /api/dashboard/orders/{order}/events — integrations log what happened (e.g. AI call transcript). */
    public function storeEvent(StoreOrderEventRequest $request, Order $order): JsonResponse
    {
        $event = $order->events()->create([...$request->validated(), 'created_at' => now()]);

        return response()->json(['data' => ['id' => $event->id]], 201);
    }

    /** POST /api/dashboard/orders/{order}/calls — the voice service reports a finished call (+ WAV recording). */
    public function storeCall(StoreCallRequest $request, Order $order): JsonResponse
    {
        $call = $this->calls->record($order, $request->safe()->except('recording'), $request->file('recording'));

        return response()->json(['data' => ['id' => $call->id, 'nextCallAt' => $order->fresh()->next_call_at?->toIso8601String()]], 201);
    }

    /** POST /api/dashboard/orders/{order}/release — take an order off fraud hold. */
    public function release(Order $order): OrderResource
    {
        return new OrderResource($this->orders->release($order));
    }

    /** GET /api/dashboard/calls/{call}/recording — streams the call's WAV file. */
    public function recording(Call $call)
    {
        $file = $this->calls->recordingStream($call);
        abort_if($file === null, 404, 'This call has no recording.');

        return response()->file($file[0], ['Content-Type' => 'audio/wav', 'Cache-Control' => 'private, max-age=3600']);
    }
}
