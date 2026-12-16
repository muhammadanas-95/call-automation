<?php

namespace App\Console\Commands;

use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Console\Command;
use Throwable;

/**
 * Keeps WhatsApp moving: sends queued messages, reads customer replies, sends reminders. Run it next to the
 * API (`php artisan whatsapp:run`); in production keep it alive with a process manager.
 */
class WhatsAppRun extends Command
{
    protected $signature = 'whatsapp:run {--once : Do one round and exit}';

    protected $description = 'Send queued WhatsApp messages, handle customer replies and send reminders';

    public function handle(WhatsAppService $whatsapp): int
    {
        if (! $whatsapp->enabled()) {
            $this->error('WhatsApp is off. Set WHATSAPP_DRIVER=greenapi, GREEN_API_INSTANCE_ID and GREEN_API_TOKEN in .env.');

            return self::FAILURE;
        }

        $this->info('WhatsApp worker running — Ctrl+C to stop.');
        do {
            try {
                $sent = $whatsapp->deliverQueued();
                $reminders = $whatsapp->sendDueReminders();
                $replies = $whatsapp->receive();          // waits up to 5 s for a message
                $sent += $whatsapp->deliverQueued();      // answer replies straight away

                if ($sent || $reminders || $replies) {
                    $this->line(sprintf('[%s] sent %d · replies %d · reminders %d', now()->format('H:i:s'), $sent, $replies, $reminders));
                }
            } catch (Throwable $e) {
                $this->warn('['.now()->format('H:i:s').'] '.$e->getMessage());
                if (! $this->option('once')) {
                    sleep(5); // provider down: back off, then try again
                }
            }
        } while (! $this->option('once'));

        return self::SUCCESS;
    }
}
