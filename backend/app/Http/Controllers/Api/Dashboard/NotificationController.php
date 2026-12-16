<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Models\OrderEvent;
use App\Support\Iso;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * What the store owner should hear about: finished AI calls, WhatsApp replies, new orders, orders put on
 * hold and orders that ran out of retry calls — newest first.
 */
class NotificationController extends Controller
{
    private const KIND = [
        'call:ended' => 'call', 'created' => 'order', 'held' => 'held', 'call:exhausted' => 'exhausted',
        'whatsapp:reply' => 'whatsapp',
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $limit = (int) ($request->validate(['limit' => ['nullable', 'integer', 'min:1', 'max:50']])['limit'] ?? 15);

        $events = OrderEvent::query()
            ->whereIn('type', array_keys(self::KIND))
            ->with('order:id,order_number,customer_name,total,status')
            ->latest('id')
            ->limit($limit)
            ->get();

        return response()->json([
            'data' => $events->filter(fn (OrderEvent $e) => $e->order !== null)->values()->map(fn (OrderEvent $e) => [
                'id' => $e->id,
                'kind' => self::KIND[$e->type],
                // call outcome, or what a WhatsApp reply did (confirmed, cancelled, updated, …)
                'outcome' => $e->meta['outcome'] ?? $e->meta['action'] ?? null,
                'message' => $e->message,
                'orderId' => $e->order->id,
                'orderNumber' => $e->order->order_number,
                'customerName' => $e->order->customer_name,
                'total' => $e->order->total,
                'status' => $e->order->status->value,
                'createdAt' => Iso::format($e->created_at),
            ]),
        ]);
    }
}
