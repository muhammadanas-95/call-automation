<?php

namespace App\Console\Commands;

use App\Models\BlockedCustomer;
use App\Models\Call;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\OrderItem;
use Database\Seeders\DemoSeeder;
use Illuminate\Console\Command;
use Illuminate\Console\ConfirmableTrait;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Puts the demo back to a clean, current state before showing it to someone.
 * By default only demo data is replaced; orders placed by hand (and their recordings) are kept.
 */
class DemoReset extends Command
{
    use ConfirmableTrait;

    protected $signature = 'demo:reset
        {--all : Delete every order, call and recording, not only demo data}
        {--force : Run without asking in production}';

    protected $description = 'Remove the demo orders and calls, then seed a fresh month of demo activity';

    public function handle(): int
    {
        if (! $this->confirmToProceed()) {
            return self::FAILURE;
        }

        $all = (bool) $this->option('all');
        $orders = fn () => Order::query()->when(! $all, fn ($q) => $q->where('source', DemoSeeder::SOURCE));
        $ids = fn () => $orders()->select('id');

        $recordings = Call::query()->whereIn('order_id', $ids())->whereNotNull('recording_path')->pluck('recording_path');
        $removed = $orders()->count();

        DB::transaction(function () use ($orders, $ids, $all) {
            Call::query()->whereIn('order_id', $ids())->delete();
            OrderEvent::query()->whereIn('order_id', $ids())->delete();
            OrderItem::query()->whereIn('order_id', $ids())->delete();
            $orders()->delete();
            BlockedCustomer::query()->when(! $all, fn ($q) => $q->whereIn('phone', DemoSeeder::phones()))->delete();
        });
        // Files go last: if the database step fails, no call is left pointing at a deleted recording.
        Storage::disk(config('orvello.calls.recordings_disk'))->delete($recordings->all());

        $this->components->info("Removed {$removed} ".($all ? '' : 'demo ').'orders and '.$recordings->count().' recordings.');
        $this->call('db:seed', ['--class' => DemoSeeder::class, '--force' => true]);
        $this->components->info(Order::query()->where('source', DemoSeeder::SOURCE)->count().' demo orders seeded.');

        return self::SUCCESS;
    }
}
