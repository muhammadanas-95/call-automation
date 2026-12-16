<?php

namespace App\Services\WhatsApp;

use App\Models\Order;

/**
 * The words of every WhatsApp message the store sends. WhatsApp formatting: *bold*, _italic_.
 */
final class WhatsAppTexts
{
    /** The template customers fill in to change their details. The placeholders are ignored if left as they are. */
    public const UPDATE_FORMAT = "UPDATE\nAddress: House no, street, area\nCity: Your city\nPhone: 03XXXXXXXXX";

    public const PLACEHOLDERS = ['house no, street, area', 'your city', '03xxxxxxxxx'];

    /**
     * 1. Everything about the order in one message: items, total and where it is going.
     * After an UPDATE the same message goes again, headed by $heading.
     */
    public static function summary(Order $order, ?string $heading = null): string
    {
        $order->loadMissing('items');
        $store = config('orvello.store_name');

        $lines = [];
        foreach ($order->items->values() as $i => $item) {
            $lines[] = ($i + 1).". *{$item->product_name}*
"
                ."    {$item->quantity} × ".self::money($item->unit_price).' = '.self::money($item->line_total);
        }

        return "*{$store}*
"
            .($heading ?? 'Assalam o Alaikum '.self::firstName($order).'! Thank you for your order.')."

"
            ."🧾 *Order {$order->order_number}*
"
            .implode("
", $lines)."

"
            .'Delivery: '.($order->shipping ? self::money($order->shipping) : 'Free')."
"
            .'*Total: '.self::money($order->total)."* (Cash on Delivery)

"
            ."📍 *Delivery address*
"
            ."{$order->address}, {$order->city}
"
            .'📞 '.self::phone($order->phone);
    }

    /** 2. Confirm or cancel, and how to change the details. */
    public static function confirm(): string
    {
        return "Please reply:
"
            ."*1* to confirm your order
"
            ."*2* to cancel it

"
            ."✏️ *To change your address or phone*, send only the lines you want to change:

"
            .self::UPDATE_FORMAT;
    }

    public static function updated(Order $order): string
    {
        return self::summary($order, '✅ *Your details have been updated.*');
    }

    /** @param  list<string>  $errors */
    public static function updateRejected(array $errors): string
    {
        return "⚠️ *We couldn't update your details.*\n"
            .implode("\n", array_map(fn ($e) => "• {$e}", $errors))."\n\n"
            ."Please send it again in this format:\n\n"
            .self::UPDATE_FORMAT;
    }

    public static function reminder(Order $order, int $callInMinutes): string
    {
        return "⏰ *Reminder — Order {$order->order_number}*\n"
            .'Your order of *'.self::money($order->total)."* is still waiting for your confirmation.\n\n"
            ."• Reply *1* to confirm or *2* to cancel\n"
            ."• If we don't hear from you, we will call you in *{$callInMinutes} minutes*\n"
            ."• If the order still isn't confirmed, it will be put on hold or cancelled";
    }

    public static function confirmed(Order $order): string
    {
        return "✅ *Order {$order->order_number} is confirmed!*\n"
            .'Thank you, '.self::firstName($order).". We'll pack it and send it your way soon.\n"
            .'Please keep *'.self::money($order->total).'* ready in cash at delivery.';
    }

    public static function cancelled(Order $order): string
    {
        return "❌ *Order {$order->order_number} has been cancelled.*\n"
            .'If this was a mistake, you can place it again on our website.';
    }

    public static function held(Order $order): string
    {
        return "⏸️ *Order {$order->order_number} is on hold*\n"
            ."We couldn't reach you to confirm it, so it won't be dispatched yet.\n\n"
            ."• Reply *1* to confirm it now\n"
            .'• Reply *2* to cancel it';
    }

    public static function alreadyConfirmed(Order $order): string
    {
        return "Your order {$order->order_number} is already confirmed ✅\n"
            .'To cancel it now, please contact us through our website.';
    }

    public static function alreadyCancelled(Order $order): string
    {
        return "Your order {$order->order_number} was cancelled.\n"
            .'You can place a new order on our website any time.';
    }

    public static function notUnderstood(Order $order): string
    {
        return "Sorry, we didn't understand that.\n\n"
            ."• Reply *1* to confirm order {$order->order_number}\n"
            ."• Reply *2* to cancel it\n"
            .'• To change your address or phone number, send a message starting with *UPDATE*';
    }

    public static function money(int $amount): string
    {
        return 'Rs '.number_format($amount);
    }

    /** +923001112233 → 0300 1112233 */
    public static function phone(string $e164): string
    {
        $national = '0'.substr($e164, 3);

        return strlen($national) === 11 ? substr($national, 0, 4).' '.substr($national, 4) : $e164;
    }

    private static function firstName(Order $order): string
    {
        return explode(' ', trim($order->customer_name))[0] ?: $order->customer_name;
    }
}
