<?php

namespace App\Http\Controllers\Api\Storefront;

use App\Http\Controllers\Controller;
use App\Http\Requests\Storefront\StoreOrderRequest;
use App\Http\Resources\StorefrontOrderResource;
use App\Models\Order;
use App\Services\OrderService;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

class OrderController extends Controller
{
    public function __construct(
        private readonly OrderService $orders,
        private readonly WhatsAppService $whatsapp,
    ) {}

    /** POST /api/storefront/orders — a customer places a COD order. */
    public function store(StoreOrderRequest $request): JsonResponse
    {
        $order = $this->orders->place($request->customer(), $request->lines());

        // Queues the order message for WhatsApp (sent by `php artisan whatsapp:run`). A problem here must
        // never fail the checkout: the order is already placed.
        try {
            $this->whatsapp->orderPlaced($order);
        } catch (Throwable $e) {
            Log::error('Could not queue the WhatsApp order message', ['order' => $order->id, 'error' => $e->getMessage()]);
        }

        return response()->json([
            'data' => [
                'orderNumber' => $order->order_number,
                // Lets the customer open their receipt; order numbers alone are guessable.
                'token' => $order->public_token,
            ],
        ], 201);
    }

    /** GET /api/storefront/orders/{orderNumber}?token=… — the customer's own receipt. */
    public function show(Request $request, string $orderNumber): StorefrontOrderResource
    {
        $order = Order::query()->where('order_number', $orderNumber)->with('items')->firstOrFail();

        abort_unless(hash_equals($order->public_token, (string) $request->query('token')), 404);

        return new StorefrontOrderResource($order);
    }
}
