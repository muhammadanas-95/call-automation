<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AnalyticsController extends Controller
{
    /** GET /api/dashboard/analytics?days=7|30|90 */
    public function __invoke(Request $request, AnalyticsService $analytics): JsonResponse
    {
        $days = (int) ($request->validate(['days' => ['nullable', 'integer', 'in:7,30,90']])['days'] ?? 30);

        return response()->json(['data' => $analytics->report($days)]);
    }
}
