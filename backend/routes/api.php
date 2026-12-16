<?php

use App\Http\Controllers\Api\Dashboard\OrderController as DashboardOrderController;
use App\Http\Controllers\Api\Dashboard\AnalyticsController;
use App\Http\Controllers\Api\Dashboard\CustomerController;
use App\Http\Controllers\Api\Dashboard\NotificationController;
use App\Http\Controllers\Api\Dashboard\OverviewController;
use App\Http\Controllers\Api\Storefront\CatalogController;
use App\Http\Controllers\Api\Storefront\OrderController as StorefrontOrderController;
use Illuminate\Support\Facades\Route;

// Public storefront API — called by the Next.js storefront.
Route::prefix('storefront')->group(function () {
    Route::get('categories', [CatalogController::class, 'categories']);
    Route::get('products', [CatalogController::class, 'products']);
    Route::get('products/{slug}', [CatalogController::class, 'product']);

    Route::post('orders', [StorefrontOrderController::class, 'store'])->middleware('throttle:storefront-orders');
    Route::get('orders/{orderNumber}', [StorefrontOrderController::class, 'show']);
});

// Merchant dashboard API — server-to-server only, protected by a bearer token.
Route::prefix('dashboard')->middleware('dashboard.token')->group(function () {
    Route::get('overview', OverviewController::class);
    Route::get('notifications', NotificationController::class);
    Route::get('orders', [DashboardOrderController::class, 'index']);
    Route::get('orders/{order}', [DashboardOrderController::class, 'show']);
    Route::patch('orders/{order}/status', [DashboardOrderController::class, 'updateStatus']);
    Route::post('orders/{order}/events', [DashboardOrderController::class, 'storeEvent']);
    Route::post('orders/{order}/calls', [DashboardOrderController::class, 'storeCall']);
    Route::post('orders/{order}/release', [DashboardOrderController::class, 'release']);
    Route::get('calls/{call}/recording', [DashboardOrderController::class, 'recording']);
    Route::get('analytics', AnalyticsController::class);
    Route::get('customers', [CustomerController::class, 'index']);
    Route::get('customers/{phone}', [CustomerController::class, 'show']);
    Route::post('customers/{phone}/block', [CustomerController::class, 'block']);
    Route::delete('customers/{phone}/block', [CustomerController::class, 'unblock']);
});
