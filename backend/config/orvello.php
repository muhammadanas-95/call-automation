<?php

return [

    /*
    | Shared secret the Next.js server sends as "Authorization: Bearer <token>"
    | on every /api/dashboard/* request. Never expose it to browsers.
    */
    'dashboard_token' => env('ORVELLO_DASHBOARD_TOKEN'),

    'orders' => [
        'number_prefix' => env('ORVELLO_ORDER_PREFIX', 'NR-'),
        'number_offset' => 10240,
        'max_quantity_per_item' => 20,
        'max_lines' => 30,
    ],

    'shipping' => [
        'free_from' => 3000, // PKR
        'fee' => 250,        // PKR
    ],

    'calls' => [
        // A call that ends without a decision (no answer, "call me later", couldn't understand) is retried
        // after these delays — 30 minutes, then 2 hours — up to max_attempts calls in total.
        'retry_after_minutes' => [30, 120],
        'max_attempts' => 3,
        'recordings_disk' => 'local',
        // After the last retry still ends without a decision, put the order on hold for the merchant.
        'hold_when_exhausted' => true,
    ],

    // The store's name as customers see it in WhatsApp messages.
    'store_name' => env('ORVELLO_STORE_NAME', 'Noor Lifestyle'),

    'whatsapp' => [
        // "greenapi" sends real messages through GREEN-API; "off" sends nothing.
        'driver' => env('WHATSAPP_DRIVER', 'off'),

        'greenapi' => [
            // Each instance has its own host (shown in the GREEN-API console as apiUrl).
            'url' => rtrim((string) env('GREEN_API_URL', 'https://api.green-api.com'), '/'),
            'instance' => env('GREEN_API_INSTANCE_ID'),
            'token' => env('GREEN_API_TOKEN'),
        ],

        // No reply to the order message after this long → send a reminder and schedule the AI call
        // call_after_reminder_minutes later.
        'reminder_after_minutes' => (int) env('WHATSAPP_REMINDER_AFTER_MINUTES', 15),
        'call_after_reminder_minutes' => (int) env('WHATSAPP_CALL_AFTER_REMINDER_MINUTES', 30),
    ],

    'risk' => [
        // A customer whose earlier orders failed this many times (cancelled, wrong number, or 3 calls
        // without a decision) is flagged, and their new orders go on hold until you release them.
        'failed_orders_to_flag' => 3,
    ],

    'roi' => [
        // What a parcel that is shipped and then refused at the door costs the store (courier charge both
        // ways + packing), in PKR. Analytics multiplies it by the orders cancelled before shipping.
        'return_cost_per_parcel' => (int) env('ORVELLO_RETURN_COST_PER_PARCEL', 500),
    ],

    // Merchant reporting timezone (Pakistan has no DST).
    'report_utc_offset' => '+05:00',

];
