<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Protects merchant endpoints until real merchant accounts exist.
 * The Next.js server holds the token; browsers never see it.
 */
class EnsureDashboardToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('orvello.dashboard_token');
        $given = (string) $request->bearerToken();

        if ($expected === '' || ! hash_equals($expected, $given)) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        return $next($request);
    }
}
