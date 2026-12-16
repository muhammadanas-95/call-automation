<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per AI confirmation call: when, how long, how it ended, what was said, and the recording.
        Schema::create('calls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->dateTime('started_at');
            $table->dateTime('ended_at');
            $table->unsignedInteger('duration');               // seconds
            $table->string('outcome', 20)->nullable();         // confirmed|cancelled|callback|wrong_number|unreachable|null
            $table->string('language', 5)->nullable();         // en|ur — language the call ended in
            $table->json('transcript');
            $table->string('recording_path')->nullable();      // on the local disk, under recordings/
            $table->unsignedInteger('recording_bytes')->nullable();
            $table->timestamps();
            $table->index(['order_id', 'started_at']);
            $table->index('started_at');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedTinyInteger('call_attempts')->default(0)->after('status_changed_at');
            $table->timestamp('last_call_at')->nullable()->after('call_attempts');
            $table->timestamp('next_call_at')->nullable()->after('last_call_at');  // retry schedule
            $table->timestamp('held_at')->nullable()->after('next_call_at');       // fraud hold: no calls until released
            $table->string('hold_reason')->nullable()->after('held_at');
            $table->index('next_call_at');  // (orders.phone is already indexed)
        });

        // Customers the merchant blocked by hand. New orders from them go on hold.
        Schema::create('blocked_customers', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 20)->unique();
            $table->string('reason', 200);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blocked_customers');
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['next_call_at']);
            $table->dropColumn(['call_attempts', 'last_call_at', 'next_call_at', 'held_at', 'hold_reason']);
        });
        Schema::dropIfExists('calls');
    }
};
