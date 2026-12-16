<?php

namespace App\Services;

use App\Models\Call;
use App\Models\Order;
use App\Services\WhatsApp\WhatsAppService;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class CallService
{
    public function __construct(private readonly WhatsAppService $whatsapp) {}

    private const OUTCOME_TEXT = [
        'confirmed' => 'confirmed the order',
        'cancelled' => 'cancelled the order',
        'callback' => 'asked to be called back later',
        'wrong_number' => 'said it was a wrong number',
        'unreachable' => 'could not be understood',
    ];

    /**
     * Stores a finished AI call (with its recording), logs it on the order and schedules a retry
     * if the call ended without a decision.
     *
     * @param  array{started_at:string, ended_at:string, outcome:?string, language:?string, transcript:array}  $data
     */
    public function record(Order $order, array $data, ?UploadedFile $recording = null): Call
    {
        $started = CarbonImmutable::parse($data['started_at'])->utc();
        $ended = CarbonImmutable::parse($data['ended_at'])->utc();
        $outcome = $data['outcome'] ?? null;
        $duration = max(0, $ended->getTimestamp() - $started->getTimestamp());

        $path = null;
        if ($recording) {
            $path = $recording->storeAs(
                'recordings/'.$started->format('Y/m'),
                "{$order->order_number}-{$started->format('His')}-".bin2hex(random_bytes(4)).'.wav',
                config('orvello.calls.recordings_disk'),
            );
        }

        return DB::transaction(function () use ($order, $data, $started, $ended, $outcome, $duration, $path, $recording) {
            $call = $order->calls()->create([
                'started_at' => $started,
                'ended_at' => $ended,
                'duration' => $duration,
                'outcome' => $outcome,
                'language' => $data['language'] ?? null,
                'transcript' => $data['transcript'],
                'recording_path' => $path ?: null,
                'recording_bytes' => $recording?->getSize(),
            ]);

            $order->call_attempts = $order->calls()->count();
            $order->last_call_at = $ended;
            $order->next_call_at = $this->nextCallAt($order, $outcome, $ended);
            $order->save();

            $order->events()->create([
                'type' => 'call:ended',
                'message' => $outcome
                    ? "AI call ended after {$duration}s — customer ".self::OUTCOME_TEXT[$outcome]
                    : "AI call ended after {$duration}s without a decision",
                'meta' => ['outcome' => $outcome, 'duration' => $duration, 'callId' => $call->id, 'attempt' => $order->call_attempts],
                'created_at' => $ended,
            ]);

            if ($order->next_call_at) {
                $order->events()->create([
                    'type' => 'call:scheduled',
                    'message' => 'Next call scheduled — attempt '.($order->call_attempts + 1).' of '.config('orvello.calls.max_attempts'),
                    'meta' => ['at' => $order->next_call_at->toIso8601String()],
                    'created_at' => $ended,
                ]);
            } elseif (! in_array($outcome, Call::FINAL_OUTCOMES, true) && $order->status->value === 'pending') {
                $hold = (bool) config('orvello.calls.hold_when_exhausted') && ! $order->isHeld();
                if ($hold) {
                    $order->update(['held_at' => $ended, 'hold_reason' => "Not confirmed after {$order->call_attempts} calls"]);
                }
                $order->events()->create([
                    'type' => 'call:exhausted',
                    'message' => $hold
                        ? "No decision after {$order->call_attempts} calls — order put on hold"
                        : "No decision after {$order->call_attempts} calls — follow up with the customer yourself",
                    'created_at' => $ended,
                ]);
                if ($hold) {
                    $this->whatsapp->orderHeld($order);
                }
            }

            return $call;
        });
    }

    /** 30 minutes after the 1st undecided call, 2 hours after the 2nd, then stop. */
    private function nextCallAt(Order $order, ?string $outcome, CarbonImmutable $ended): ?CarbonImmutable
    {
        if (in_array($outcome, Call::FINAL_OUTCOMES, true) || $order->status->value !== 'pending') {
            return null;
        }
        $delays = config('orvello.calls.retry_after_minutes');
        $attempt = $order->call_attempts;
        if ($attempt >= (int) config('orvello.calls.max_attempts') || ! isset($delays[$attempt - 1])) {
            return null;
        }

        return $ended->addMinutes((int) $delays[$attempt - 1]);
    }

    public function recordingStream(Call $call): ?array
    {
        $disk = Storage::disk(config('orvello.calls.recordings_disk'));
        if (! $call->recording_path || ! $disk->exists($call->recording_path)) {
            return null;
        }

        return [$disk->path($call->recording_path), $disk->size($call->recording_path)];
    }
}
