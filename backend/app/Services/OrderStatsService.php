<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class OrderStatsService
{
    /** Offset in hours of the merchant's reporting timezone, e.g. +5 for Pakistan. */
    private function offsetHours(): int
    {
        [$h] = explode(':', ltrim((string) config('orvello.report_utc_offset'), '+'));

        return (int) $h;
    }

    /** SQL expression giving the local (merchant) calendar date of created_at. */
    private function localDateSql(): string
    {
        $hours = $this->offsetHours();

        return DB::connection()->getDriverName() === 'sqlite'
            ? "date(created_at, '+{$hours} hours')"
            : "DATE(DATE_ADD(created_at, INTERVAL {$hours} HOUR))";
    }

    private function localNow(): CarbonImmutable
    {
        return CarbonImmutable::now('UTC')->addHours($this->offsetHours());
    }

    /** @return array<string, int> */
    public function summary(): array
    {
        $startOfLocalDayUtc = $this->localNow()->startOfDay()->subHours($this->offsetHours());

        $row = Order::query()
            ->selectRaw('COUNT(*) as total')
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as pending', [OrderStatus::Pending->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as confirmed', [OrderStatus::Confirmed->value])
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as cancelled', [OrderStatus::Cancelled->value])
            ->selectRaw('COALESCE(SUM(CASE WHEN status = ? THEN total END), 0) as confirmed_value', [OrderStatus::Confirmed->value])
            ->selectRaw('COALESCE(SUM(CASE WHEN status = ? THEN total END), 0) as pending_value', [OrderStatus::Pending->value])
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as today', [$startOfLocalDayUtc->toDateTimeString()])
            ->selectRaw('COALESCE(AVG(total), 0) as aov')
            ->selectRaw('SUM(CASE WHEN held_at IS NOT NULL THEN 1 ELSE 0 END) as held')
            ->selectRaw('SUM(CASE WHEN status = ? AND held_at IS NULL AND next_call_at IS NOT NULL AND next_call_at <= ? THEN 1 ELSE 0 END) as due', [OrderStatus::Pending->value, now()->toDateTimeString()])
            ->toBase()
            ->first();

        $confirmed = (int) $row->confirmed;
        $cancelled = (int) $row->cancelled;
        $decided = $confirmed + $cancelled;

        return [
            'total' => (int) $row->total,
            'pending' => (int) $row->pending,
            'confirmed' => $confirmed,
            'cancelled' => $cancelled,
            'confirmedValue' => (int) $row->confirmed_value,
            'pendingValue' => (int) $row->pending_value,
            'today' => (int) $row->today,
            'avgOrderValue' => (int) round((float) $row->aov),
            'confirmationRate' => $decided > 0 ? (int) round($confirmed / $decided * 100) : 0,
            'held' => (int) $row->held,
            'callsDue' => (int) $row->due,
        ];
    }

    /** @return list<array{date:string, label:string, orders:int, confirmed:int}> */
    public function daily(int $days = 14): array
    {
        $days = max(1, min(90, $days));
        $expr = $this->localDateSql();

        $rows = Order::query()
            ->selectRaw("{$expr} as d, COUNT(*) as orders")
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as confirmed', [OrderStatus::Confirmed->value])
            ->where('created_at', '>=', now()->subDays($days + 1))
            ->groupByRaw($expr)
            ->toBase()
            ->get()
            ->keyBy(fn ($r) => (string) $r->d);

        $today = $this->localNow()->startOfDay();
        $out = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $date = $today->subDays($i);
            $key = $date->toDateString();
            $row = $rows->get($key);
            $out[] = [
                'date' => $key,
                'label' => $date->format('M j'),
                'orders' => (int) ($row->orders ?? 0),
                'confirmed' => (int) ($row->confirmed ?? 0),
            ];
        }

        return $out;
    }

    /** @return list<array{city:string, orders:int}> */
    public function topCities(int $limit = 5): array
    {
        return Order::query()
            ->select('city', DB::raw('COUNT(*) as orders'))
            ->groupBy('city')
            ->orderByDesc('orders')
            ->limit($limit)
            ->toBase()
            ->get()
            ->map(fn ($r) => ['city' => $r->city, 'orders' => (int) $r->orders])
            ->all();
    }
}
