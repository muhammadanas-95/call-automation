<?php

namespace App\Providers;

use App\Services\OrderService;
use App\Services\WhatsApp\GreenApiGateway;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // WhatsApp is on only when a provider is chosen and its keys are set; otherwise nothing is sent.
        $this->app->singleton(WhatsAppService::class, function ($app) {
            $config = config('orvello.whatsapp');
            $gateway = null;
            if ($config['driver'] === 'greenapi' && filled($config['greenapi']['instance']) && filled($config['greenapi']['token'])) {
                $gateway = new GreenApiGateway(
                    $config['greenapi']['url'],
                    (string) $config['greenapi']['instance'],
                    (string) $config['greenapi']['token'],
                );
            }

            return new WhatsAppService($app->make(OrderService::class), $gateway);
        });
    }

    public function boot(): void
    {
        Model::shouldBeStrict(! $this->app->isProduction());

        // The storefront server forwards the shopper's IP in X-Forwarded-For.
        RateLimiter::for('storefront-orders', function (Request $request) {
            $client = trim(explode(',', (string) $request->header('X-Forwarded-For'))[0]) ?: $request->ip();

            return Limit::perMinute(10)->by($client);
        });
    }
}
