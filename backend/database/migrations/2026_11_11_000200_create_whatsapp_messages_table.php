<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every WhatsApp message to or from a customer about an order. Outgoing ones are written as "queued"
        // at checkout (so placing an order never waits on WhatsApp) and sent by `php artisan whatsapp:run`.
        Schema::create('whatsapp_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->string('direction', 3);               // out | in
            $table->string('chat_id', 40);                // 923001234567@c.us
            $table->string('kind', 30);                   // summary, address, update_help, reminder, reply, …
            $table->text('body');
            $table->string('status', 10);                 // queued | sent | failed | received
            $table->string('provider_message_id', 100)->nullable();
            $table->string('error', 255)->nullable();
            $table->dateTime('sent_at')->nullable();
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();

            $table->index(['status', 'id']);
            $table->index('chat_id');
        });

        Schema::table('orders', function (Blueprint $table) {
            // When to send the "still waiting for your confirmation" reminder, and when it went out.
            $table->dateTime('whatsapp_reminder_at')->nullable()->index();
            $table->dateTime('whatsapp_reminded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['whatsapp_reminder_at']);
            $table->dropColumn(['whatsapp_reminder_at', 'whatsapp_reminded_at']);
        });
        Schema::dropIfExists('whatsapp_messages');
    }
};
