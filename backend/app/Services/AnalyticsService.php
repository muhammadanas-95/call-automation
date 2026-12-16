<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Call;
use App\Models\Order;
use App\Models\OrderEvent;
use Carbon\CarbonImmutable;

/**
 * Store analytics for a date range, in the merchant's local time (Pakistan, UTC+5).
 * Computed in PHP over the range's rows — plenty fast at single-store volumes.
 */
class AnalyticsService
{
    private function offset(): int
    {
        return (int) explode(':', ltrim((string) config('orvello.report_utc_offset'), '+'))[0];
    }

    private function local(CarbonImmutable $utc): CarbonImmutable
    {
        return $utc->addHours($this->offset());
    }

    public function report(int $days): array
    {
        $days = max(7, min(90, $days));
        $todayLocal = CarbonImmutable::now('UTC')->addHours($this->offset())->startOfDay();
        $fromLocal = $todayLocal->subDays($days - 1);
        $fromUtc = $fromLocal->subHours($this->offset());

        $orders = Order::query()->where('created_at', '>=', $fromUtc)->get(['id', 'status', 'total', 'created_at']);
        $calls = Call::query()->where('started_at', '>=', $fromUtc)->orderBy('started_at')->get(['id', 'order_id', 'started_at', 'duration', 'outcome']);

        return [
            'days' => $days,
            'orders' => $this->orderTotals($orders),
            'daily' => $this->daily($orders, $fromLocal, $days),
            'calls' => $this->calls($calls),
            'savings' => $this->savings($orders, $calls, $fromUtc),
        ];
    }

    /**
     * What confirming by phone saved: an order cancelled on the call is a parcel that was never shipped
     * and refused at the door. The rupee figure is an estimate (config orvello.roi).
     */
    private function savings($orders, $calls, CarbonImmutable $fromUtc): array
    {
        $cancelled = $orders->where('status', OrderStatus::Cancelled);
        $cost = (int) config('orvello.roi.return_cost_per_parcel');

        return [
            'cancelledBeforeShipping' => $cancelled->count(),
            'cancelledValue' => (int) $cancelled->sum('total'),
            'returnCostPerParcel' => $cost,
            'returnShippingSaved' => $cancelled->count() * $cost,
            'ordersHeld' => OrderEvent::query()->where('type', 'held')->where('created_at', '>=', $fromUtc)->distinct()->count('order_id'),
            'callMinutes' => (int) ceil($calls->sum('duration') / 60),
        ];
    }

    private function orderTotals($orders): array
    {
        $confirmed = $orders->where('status', OrderStatus::Confirmed)->count();
        $cancelled = $orders->where('status', OrderStatus::Cancelled)->count();
        $decided = $confirmed + $cancelled;

        return [
            'total' => $orders->count(),
            'confirmed' => $confirmed,
            'cancelled' => $cancelled,
            'pending' => $orders->where('status', OrderStatus::Pending)->count(),
            'confirmationRate' => $decided ? (int) round($confirmed / $decided * 100) : null,
            'confirmedValue' => (int) $orders->where('status', OrderStatus::Confirmed)->sum('total'),
        ];
    }

    private function daily($orders, CarbonImmutable $fromLocal, int $days): array
    {
        $buckets = [];
        for ($i = 0; $i < $days; $i++) {
            $d = $fromLocal->addDays($i);
            $buckets[$d->toDateString()] = ['date' => $d->toDateString(), 'orders' => 0, 'confirmed' => 0, 'cancelled' => 0];
        }
        foreach ($orders as $o) {
            $key = $this->local(CarbonImmutable::instance($o->created_at)->utc())->toDateString();
            if (! isset($buckets[$key])) {
                continue;
            }
            $buckets[$key]['orders']++;
            if ($o->status === OrderStatus::Confirmed) {
                $buckets[$key]['confirmed']++;
            } elseif ($o->status === OrderStatus::Cancelled) {
                $buckets[$key]['cancelled']++;
            }
        }

        return array_values($buckets);
    }

    private function calls($calls): array
    {
        $outcomes = ['confirmed' => 0, 'cancelled' => 0, 'callback' => 0, 'wrong_number' => 0, 'unreachable' => 0, 'none' => 0];
        $byHour = array_map(fn ($h) => ['hour' => $h, 'calls' => 0, 'decided' => 0], range(0, 23));
        foreach ($calls as $c) {
            $outcomes[$c->outcome ?? 'none']++;
            $hour = (int) $this->local(CarbonImmutable::instance($c->started_at)->utc())->format('G');
            $byHour[$hour]['calls']++;
            if ($c->isDecisive()) {
                $byHour[$hour]['decided']++;
            }
        }

        // First-call resolution: of the orders called in this range, how many were settled on their first call.
        $firstCalls = $calls->groupBy('order_id')->map(fn ($group) => $group->first());
        $resolvedFirst = $firstCalls->filter(fn (Call $c) => $c->isDecisive())->count();
        $decidedOrders = $calls->filter(fn (Call $c) => $c->isDecisive())->groupBy('order_id');
        $attemptsToDecide = $decidedOrders->map(function ($decisive, $orderId) use ($calls) {
            $settledAt = $decisive->first()->started_at;

            return $calls->where('order_id', $orderId)->filter(fn ($c) => $c->started_at <= $settledAt)->count();
        });

        $decided = $outcomes['confirmed'] + $outcomes['cancelled'];

        return [
            'total' => $calls->count(),
            'decided' => $decided,
            'decisionRate' => $calls->count() ? (int) round($decided / $calls->count() * 100) : null,
            'avgDuration' => $calls->count() ? (int) round($calls->avg('duration')) : null,
            'ordersCalled' => $firstCalls->count(),
            'firstCallResolution' => $firstCalls->count() ? (int) round($resolvedFirst / $firstCalls->count() * 100) : null,
            'avgAttemptsToDecide' => $attemptsToDecide->count() ? round($attemptsToDecide->avg(), 1) : null,
            'outcomes' => $outcomes,
            'byHour' => $byHour,
        ];
    }
}
