<?php

namespace Database\Seeders;

use App\Models\Order;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(CatalogSeeder::class);

        // Demo activity once; `php artisan demo:reset` refreshes it later.
        if (Order::query()->where('source', DemoSeeder::SOURCE)->doesntExist()) {
            $this->call(DemoSeeder::class);
        }
    }
}
