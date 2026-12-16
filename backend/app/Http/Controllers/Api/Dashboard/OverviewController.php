<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\OrderStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OverviewController extends Controller
{
    /** GET /api/dashboard/overview?days=14 — KPIs, daily series and top cities in one call. */
    public function __invoke(Request $request, OrderStatsService $stats): JsonResponse
    {
        $days = (int) $request->integer('days', 14);

        return response()->json([
            'data' => [
                'stats' => $stats->summary(),
                'daily' => $stats->daily($days),
                'cities' => $stats->topCities(5),
            ],
        ]);
    }
}
