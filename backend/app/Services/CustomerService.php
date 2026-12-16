<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\BlockedCustomer;
use App\Models\Order;
use App\Support\Iso;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Customers are identified by their phone number (E.164), the one thing every COD order has.
 */
class CustomerService
{
    /**
     * An order "failed" if it was cancelled, the customer said it was a wrong number,
     * or it was called the maximum number of times without a decision.
     */
    public function failedOrdersQuery(): Builder
    {
        $max = (int) config('orvello.calls.max_attempts');

        return Order::query()->where(function (Builder $q) use ($max) {
            $q->where('status', OrderStatus::Cancelled->value)
                ->orWhereHas('calls', fn (Builder $c) => $c->where('outcome', 'wrong_number'))
                ->orWhere(fn (Builder $p) => $p->where('status', OrderStatus::Pending->value)->where('call_attempts', '>=', $max));
        });
    }

    /** @return array{orders:int, confirmed:int, cancelled:int, pending:int, failed:int, confirmedValue:int, blocked:bool, blockReason:?string, risky:bool} */
    public function summary(string $phone, ?int $exceptOrderId = null): array
    {
        $orders = Order::query()->where('phone', $phone)
            ->when($exceptOrderId, fn ($q, $id) => $q->whereKeyNot($id));

        $row = (clone $orders)
            ->selectRaw('COUNT(*) as orders')
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as confirmed', [OrderStatus::Confirmed->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as cancelled', [OrderStatus::Cancelled->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as pending', [OrderStatus::Pending->value])
            ->selectRaw('COALESCE(SUM(CASE WHEN status = ? THEN total END), 0) as confirmed_value', [OrderStatus::Confirmed->value])
            ->toBase()->first();

        $failed = $this->failedOrdersQuery()->where('phone', $phone)
            ->when($exceptOrderId, fn ($q, $id) => $q->whereKeyNot($id))
            ->count();
        $block = BlockedCustomer::query()->where('phone', $phone)->first();

        return [
            'orders' => (int) $row->orders,
            'confirmed' => (int) $row->confirmed,
            'cancelled' => (int) $row->cancelled,
            'pending' => (int) $row->pending,
            'failed' => $failed,
            'confirmedValue' => (int) $row->confirmed_value,
            'blocked' => $block !== null,
            'blockReason' => $block?->reason,
            'risky' => $failed >= (int) config('orvello.risk.failed_orders_to_flag'),
        ];
    }

    /** Why a new order from this phone should be held, or null if it shouldn't. */
    public function holdReasonFor(string $phone, ?int $exceptOrderId = null): ?string
    {
        $s = $this->summary($phone, $exceptOrderId);
        if ($s['blocked']) {
            return 'Customer is blocked'.($s['blockReason'] ? ": {$s['blockReason']}" : '');
        }
        if ($s['risky']) {
            return "Customer flagged: {$s['failed']} earlier orders failed (cancelled, wrong number or no answer)";
        }

        return null;
    }

    /**
     * All customers with their order counts, newest activity first.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function list(?string $search = null, ?string $filter = null, int $limit = 200): Collection
    {
        $failedIds = $this->failedOrdersQuery()->pluck('id')->all();
        $blocked = BlockedCustomer::query()->pluck('reason', 'phone');
        $threshold = (int) config('orvello.risk.failed_orders_to_flag');

        $rows = Order::query()
            ->search($search)
            ->select('phone')
            ->selectRaw('COUNT(*) as orders')
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as confirmed', [OrderStatus::Confirmed->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as cancelled', [OrderStatus::Cancelled->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as pending', [OrderStatus::Pending->value])
            ->selectRaw('COALESCE(SUM(CASE WHEN status = ? THEN total END), 0) as confirmed_value', [OrderStatus::Confirmed->value])
            ->selectRaw('MAX(id) as last_order_id')
            ->selectRaw('MAX(created_at) as last_order_at')
            ->selectRaw($failedIds === [] ? '0 as failed' : 'SUM(CASE WHEN id IN ('.implode(',', array_map('intval', $failedIds)).') THEN 1 ELSE 0 END) as failed')
            ->groupBy('phone')
            ->orderByDesc(DB::raw('MAX(id)'))
            ->limit($limit)
            ->toBase()
            ->get();

        $latest = Order::query()->whereIn('id', $rows->pluck('last_order_id'))->get(['id', 'customer_name', 'city'])->keyBy('id');

        return $rows->map(function ($r) use ($latest, $blocked, $threshold) {
            $last = $latest[$r->last_order_id] ?? null;

            return [
                'phone' => $r->phone,
                'name' => $last?->customer_name ?? '',
                'city' => $last?->city ?? '',
                'orders' => (int) $r->orders,
                'confirmed' => (int) $r->confirmed,
                'cancelled' => (int) $r->cancelled,
                'pending' => (int) $r->pending,
                'failed' => (int) $r->failed,
                'confirmedValue' => (int) $r->confirmed_value,
                'lastOrderAt' => $r->last_order_at ? Iso::format(CarbonImmutable::parse($r->last_order_at, 'UTC')) : null,
                'blocked' => $blocked->has($r->phone),
                'risky' => (int) $r->failed >= $threshold,
            ];
        })->filter(fn ($c) => match ($filter) {
            'flagged' => $c['blocked'] || $c['risky'],
            'repeat' => $c['orders'] > 1,
            default => true,
        })->values();
    }
}
