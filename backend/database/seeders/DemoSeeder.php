<?php

namespace Database\Seeders;

use App\Enums\OrderStatus;
use App\Models\BlockedCustomer;
use App\Models\Order;
use App\Models\Product;
use App\Services\CallService;
use App\Services\OrderService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * A month of realistic demo activity: orders, AI calls with transcripts, retries, a flagged and a blocked
 * customer, and a few fresh orders left pending so a live call can be shown.
 *
 * Nothing is inserted by hand. Each scenario is replayed through OrderService and CallService with the clock
 * moved to when it "happened", so demo data always has the same shape as real data. Times are relative to
 * now, so the dashboard looks current whenever this runs.
 *
 * Demo orders carry source = "demo"; `php artisan demo:reset` removes exactly those and seeds again.
 * Calls have transcripts but no recordings: make a real call from the dashboard to get one.
 */
class DemoSeeder extends Seeder
{
    public const SOURCE = 'demo';

    private const STORE = ['en' => 'Noor Lifestyle', 'ur' => 'نور لائف اسٹائل'];

    /** key => [name, city, address]. Phones are +92300555 01NN. */
    private const CUSTOMERS = [
        1 => ['Ayesha Khan', 'Lahore', 'House 14, Street 3, Block C, Gulberg III'],
        2 => ['Bilal Ahmed', 'Karachi', 'Flat 8, Block 13-D, Gulshan-e-Iqbal'],
        3 => ['Sana Iqbal', 'Islamabad', 'House 7, Street 12, F-10/2'],
        4 => ['Usman Raza', 'Lahore', 'House 221, Block J, Johar Town'],
        5 => ['Fatima Malik', 'Rawalpindi', 'House 45, Street 9, Satellite Town'],
        6 => ['Hamza Sheikh', 'Faisalabad', 'Shop 12, Susan Road, Madina Town'],
        7 => ['Zainab Hussain', 'Karachi', 'House 31, Khayaban-e-Shahbaz, DHA Phase 6'],
        8 => ['Omar Farooq', 'Multan', 'House 9, Gulgasht Colony'],
        9 => ['Maryam Siddiqui', 'Peshawar', 'House 18, Sector E, Hayatabad Phase 1'],
        10 => ['Imran Butt', 'Sialkot', 'House 5, Model Town'],
        11 => ['Hira Aslam', 'Lahore', 'Flat 3B, Askari 10'],
        12 => ['Tariq Mehmood', 'Gujranwala', 'House 77, Satellite Town'],
        13 => ['Nida Chaudhry', 'Islamabad', 'House 102, Street 44, G-11/3'],
        14 => ['Kashif Javed', 'Karachi', 'House 12, Block 2, PECHS'],          // cancels repeatedly → flagged
        15 => ['Saad Qureshi', 'Hyderabad', 'House 3, Latifabad Unit 7'],       // wrong number → blocked
        16 => ['Rabia Anwar', 'Sargodha', 'House 26, Zafar Colony'],
        17 => ['Danish Ali', 'Quetta', 'House 8, Jinnah Town'],
        18 => ['Mehwish Tariq', 'Lahore', 'House 60, Block D, DHA Phase 5'],
        19 => ['Faisal Nadeem', 'Bahawalpur', 'House 14, Model Town A'],
        20 => ['Amna Riaz', 'Karachi', 'Flat 21, Clifton Block 5'],
    ];

    /**
     * [customer, items, when, flow, language, new address]
     * when: [days ago, "HH:MM" Pakistan time] or [minutes ago]. Oldest first: holds depend on earlier orders.
     */
    private const SCENARIOS = [
        [1, ['essential-tee' => 2], [28, '11:20'], 'confirm', 'en'],
        [2, ['airflow-earbuds' => 1], [27, '15:05'], 'confirm', 'ur'],
        [14, ['street-sneakers' => 1], [26, '12:40'], 'cancel', 'en'],
        [4, ['pulse-smartwatch' => 1], [25, '17:30'], 'confirm', 'en'],
        [5, ['silk-saree' => 1], [24, '10:50'], 'address', 'en', 'House 22, Street 5, Bahria Town Phase 4'],
        [6, ['bifold-wallet' => 1, 'round-sunglasses' => 1], [23, '13:15'], 'confirm', 'ur'],
        [14, ['studio-headphones' => 1], [22, '16:45'], 'cancel', 'ur'],
        [7, ['woven-tote' => 1], [21, '11:05'], 'question', 'en'],
        [8, ['commuter-backpack' => 1], [20, '18:20'], 'callback_confirm', 'ur'],
        [15, ['navy-suit' => 1], [19, '12:10'], 'wrong_number', 'en'],
        [9, ['ceramic-cups' => 2], [18, '14:35'], 'confirm', 'en'],
        [10, ['orbit-watch' => 1], [17, '10:25'], 'cancel', 'en'],
        [11, ['chambray-shirt' => 1, 'essential-tee' => 1], [16, '19:00'], 'confirm', 'ur'],
        [14, ['floor-lamp' => 1], [14, '13:50'], 'cancel', 'en'],
        [12, ['airflow-earbuds' => 2], [13, '15:40'], 'confirm', 'en'],
        [1, ['woven-tote' => 1], [12, '11:30'], 'confirm', 'ur'],
        [13, ['pulse-smartwatch' => 1], [11, '17:10'], 'question', 'ur'],
        [16, ['essential-tee' => 3], [10, '12:55'], 'exhausted', 'en'],
        [17, ['street-sneakers' => 1], [9, '16:15'], 'confirm', 'en'],
        [18, ['silk-saree' => 1], [8, '10:40'], 'manual', 'en'],
        [2, ['bifold-wallet' => 1], [7, '14:20'], 'confirm', 'en'],
        [19, ['studio-headphones' => 1], [6, '18:05'], 'cancel', 'ur'],
        [20, ['round-sunglasses' => 2], [5, '11:45'], 'address', 'en', 'Flat 4, Sea View Apartments, DHA Phase 5'],
        [3, ['commuter-backpack' => 1], [4, '13:25'], 'confirm', 'ur'],
        [4, ['ceramic-cups' => 1], [3, '16:50'], 'callback_confirm', 'en'],
        [9, ['orbit-watch' => 1], [2, '12:15'], 'confirm', 'ur'],
        [11, ['floor-lamp' => 1], [1, '15:30'], 'confirm', 'en'],
        [6, ['navy-suit' => 1], [1, '18:40'], 'cancel', 'en'],
        // Today
        [12, ['pulse-smartwatch' => 1], [240], 'no_answer', 'en'],          // retry is due now
        [14, ['airflow-earbuds' => 1], [225], 'fresh', 'en'],               // held: customer flagged
        [15, ['studio-headphones' => 1], [210], 'fresh', 'en'],             // held: customer blocked
        [17, ['bifold-wallet' => 1], [205], 'retry_scheduled', 'ur'],       // next call in ~20 minutes
        [7, ['essential-tee' => 2], [95], 'confirm', 'ur'],
        [3, ['woven-tote' => 1], [35], 'fresh', 'en'],                      // fresh orders for a live call
        [20, ['silk-saree' => 1], [18], 'fresh', 'en'],
        [5, ['airflow-earbuds' => 1, 'round-sunglasses' => 1], [6], 'fresh', 'en'],
    ];

    private const OUTCOME_LABEL = ['confirmed' => 'confirmed the order', 'cancelled' => 'cancelled the order'];

    /** What the two sides say, matching the voice agent's script (voice/app/agent/script.py). */
    private const SAY = [
        'en' => [
            'yes' => 'Yes, please confirm it.',
            'cancel' => "No, I don't want it anymore. Please cancel the order.",
            'change' => 'Yes, but please deliver it to a different address.',
            'ask_address' => 'Sure. Please tell me your complete new address.',
            'address_ok' => "Yes, that's correct.",
            'question' => 'When will it be delivered?',
            'answer' => 'Your order will arrive in two to five working days, and you pay the rider in cash. Shall I confirm your order, yes or no?',
            'okay' => 'Okay, confirm it.',
            'later' => "I'm driving right now, can you call me later?",
            'wrong' => "I didn't order anything. You have the wrong number.",
            'confirmed' => 'Your order is confirmed and will reach you in two to five working days. Thank you, have a great day!',
            'cancelled' => "No problem, I've cancelled your order. Thank you for your time. Goodbye!",
            'callback' => "No problem, we'll call you back a little later. Goodbye!",
            'wrong_number' => 'Sorry for the trouble, it looks like we have the wrong number. Goodbye!',
        ],
        'ur' => [
            'yes' => 'جی ہاں، کنفرم کر دیں۔',
            'cancel' => 'نہیں، مجھے نہیں چاہیے۔ آرڈر کینسل کر دیں۔',
            'change' => 'جی، لیکن ڈیلیوری ایڈریس تبدیل کرنا ہے۔',
            'ask_address' => 'جی ضرور، براہ کرم اپنا مکمل نیا ایڈریس بتا دیں۔',
            'address_ok' => 'جی، بالکل درست ہے۔',
            'question' => 'ڈیلیوری کب تک ہوگی؟',
            'answer' => 'آپ کا آرڈر دو سے پانچ ورکنگ دن میں پہنچ جائے گا۔ کیا میں آپ کا آرڈر کنفرم کر دوں؟ جی ہاں یا نہیں؟',
            'okay' => 'ٹھیک ہے، کنفرم کر دیں۔',
            'later' => 'میں ابھی مصروف ہوں، بعد میں کال کریں۔',
            'wrong' => 'میں نے کوئی آرڈر نہیں کیا، غلط نمبر ہے۔',
            'confirmed' => 'آپ کا آرڈر کنفرم ہو گیا ہے اور دو سے پانچ دن میں آپ تک پہنچ جائے گا۔ بہت شکریہ، اللہ حافظ!',
            'cancelled' => 'ٹھیک ہے، آپ کا آرڈر کینسل کر دیا گیا ہے۔ وقت دینے کا شکریہ، اللہ حافظ!',
            'callback' => 'کوئی بات نہیں، ہم آپ کو بعد میں دوبارہ کال کر لیں گے۔ اللہ حافظ!',
            'wrong_number' => 'معذرت، شاید غلط نمبر پر کال ہو گئی۔ اللہ حافظ!',
        ],
    ];

    private OrderService $orders;

    private CallService $calls;

    private CarbonImmutable $now;

    public static function phone(int $customer): string
    {
        return sprintf('+92300555%04d', 100 + $customer);
    }

    /** @return list<string> */
    public static function phones(): array
    {
        return array_map(self::phone(...), array_keys(self::CUSTOMERS));
    }

    public function run(OrderService $orders, CallService $calls): void
    {
        if (Product::query()->doesntExist()) {
            $this->call(CatalogSeeder::class);
        }

        $this->orders = $orders;
        $this->calls = $calls;
        $this->now = CarbonImmutable::now('UTC');

        try {
            foreach (self::SCENARIOS as $scenario) {
                $this->play(...$scenario);
            }
        } finally {
            Carbon::setTestNow();
        }
    }

    private function play(int $customer, array $items, array $when, string $flow, string $lang, ?string $newAddress = null): void
    {
        [$name, $city, $address] = self::CUSTOMERS[$customer];
        $at = $this->when($when);

        Carbon::setTestNow($at);
        $order = $this->orders->place(
            ['name' => $name, 'phone' => self::phone($customer), 'city' => $city, 'address' => $address, 'notes' => null],
            array_map(fn ($slug, $qty) => ['product_id' => $slug, 'quantity' => $qty], array_keys($items), $items),
            ['created_at' => $at, 'source' => self::SOURCE],
        );
        if ($order->isHeld()) {
            return; // held orders wait for the merchant
        }

        foreach ($this->steps($flow, $lang, $newAddress) as $step) {
            $at = $at->addMinutes($step['after']);
            if (isset($step['manual'])) {
                Carbon::setTestNow($at);
                $this->orders->updateStatus($order, OrderStatus::from($step['manual']), 'updated manually from the dashboard');
            } elseif (isset($step['block'])) {
                Carbon::setTestNow($at);
                BlockedCustomer::query()->updateOrCreate(['phone' => $order->phone], ['reason' => $step['block']]);
            } else {
                $at = $this->aiCall($order, $at, $lang, $step);
            }
        }
    }

    /** One AI call, saved the way the voice service saves it: status first, then the call itself. */
    private function aiCall(Order $order, CarbonImmutable $start, string $lang, array $step): CarbonImmutable
    {
        $end = $start->addSeconds($step['seconds']);
        $outcome = $step['outcome'];
        $address = $step['address'] ?? null;
        $transcript = [['role' => 'agent', 'text' => $this->greeting($order, $lang)]];
        foreach ($step['turns'] as $i => $text) {
            $transcript[] = ['role' => $i % 2 === 0 ? 'customer' : 'agent', 'text' => $text];
        }

        Carbon::setTestNow($start);
        $order->events()->create([
            'type' => 'call:started',
            'message' => 'AI confirmation call started (groq brain)',
            'created_at' => $start,
        ]);

        Carbon::setTestNow($end);
        if (isset(self::OUTCOME_LABEL[$outcome])) {
            $reason = 'customer '.self::OUTCOME_LABEL[$outcome].' on an AI call'.($address ? ' (new address given)' : '');
            $this->orders->updateStatus($order, OrderStatus::from($outcome), $reason, $address);
        }
        $this->calls->record($order, [
            'started_at' => $start->toIso8601String(),
            'ended_at' => $end->toIso8601String(),
            'outcome' => $outcome,
            'language' => $lang,
            'transcript' => $transcript,
        ]);

        return $end;
    }

    /**
     * Calls are lists of lines after the greeting, customer first. `after` is minutes since the previous step.
     *
     * @return list<array<string, mixed>>
     */
    private function steps(string $flow, string $lang, ?string $newAddress): array
    {
        $s = self::SAY[$lang];
        $readBack = $lang === 'ur'
            ? "میں نے نیا ایڈریس لکھ لیا ہے: {$newAddress}۔ کیا یہ درست ہے؟"
            : "I've noted your new address as {$newAddress}. Is that correct?";

        $confirm = ['outcome' => 'confirmed', 'seconds' => 44, 'turns' => [$s['yes'], $s['confirmed']]];
        $callback = ['outcome' => 'callback', 'seconds' => 29, 'turns' => [$s['later'], $s['callback']]];
        $noAnswer = ['outcome' => null, 'seconds' => 16, 'turns' => []]; // hung up during the greeting

        return match ($flow) {
            'confirm' => [['after' => 8, ...$confirm]],
            'cancel' => [['after' => 8, 'outcome' => 'cancelled', 'seconds' => 37, 'turns' => [$s['cancel'], $s['cancelled']]]],
            'question' => [['after' => 8, 'outcome' => 'confirmed', 'seconds' => 63,
                'turns' => [$s['question'], $s['answer'], $s['okay'], $s['confirmed']]]],
            'address' => [['after' => 8, 'outcome' => 'confirmed', 'seconds' => 88, 'address' => $newAddress,
                'turns' => [$s['change'], $s['ask_address'], "{$newAddress}.", $readBack, $s['address_ok'], $s['confirmed']]]],
            'callback_confirm' => [['after' => 8, ...$callback], ['after' => 33, ...$confirm]],
            'wrong_number' => [
                ['after' => 8, 'outcome' => 'wrong_number', 'seconds' => 27, 'turns' => [$s['wrong'], $s['wrong_number']]],
                ['after' => 1440, 'manual' => 'cancelled'],
                ['after' => 1, 'block' => 'Fake orders: says wrong number every time'],
            ],
            'exhausted' => [['after' => 8, ...$noAnswer], ['after' => 32, ...$callback], ['after' => 123, ...$noAnswer]],
            'manual' => [['after' => 25, 'manual' => 'confirmed']],
            'no_answer' => [['after' => 10, ...$noAnswer]],
            'retry_scheduled' => [['after' => 10, ...$noAnswer], ['after' => 95, ...$callback]],
            default => [], // fresh: not called yet
        };
    }

    private function greeting(Order $order, string $lang): string
    {
        $first = explode(' ', $order->customer_name)[0];
        $items = $order->items;
        $extra = $items->count() - 1;
        $total = number_format($order->total);
        $returning = Order::query()->where('phone', $order->phone)->whereKeyNot($order->id)
            ->where('status', OrderStatus::Confirmed->value)->exists();

        if ($lang === 'ur') {
            $what = $items->first()->product_name.($extra > 0 ? ' اور '.($extra === 1 ? 'ایک' : $extra).' دیگر چیزوں' : '');

            return implode(' ', array_filter([
                "السلام علیکم {$first}! میں ".self::STORE['ur'].' سے بات کر رہا ہوں۔ یہ کال ریکارڈ ہو رہی ہے۔',
                $returning ? 'دوبارہ خریداری کا بہت شکریہ!' : null,
                "آپ نے {$what} کا آرڈر دیا ہے، {$total} روپے، کیش آن ڈیلیوری۔",
                "ڈیلیوری {$order->address}، {$order->city} پر ہوگی۔",
                'کیا میں آرڈر کنفرم کر دوں؟',
            ]));
        }

        $what = $items->first()->product_name.($extra > 0 ? " and {$extra} more item".($extra > 1 ? 's' : '') : '');

        return implode(' ', array_filter([
            "Hi {$first}, this is ".self::STORE['en'].' on a recorded line.',
            $returning ? 'Thanks for shopping with us again!' : null,
            "You ordered {$what}, {$total} rupees, cash on delivery.",
            "We'll deliver it to {$order->address}, {$order->city}.",
            'Shall I confirm your order?',
        ]));
    }

    /** [days ago, "HH:MM" local] or [minutes ago] → UTC. */
    private function when(array $when): CarbonImmutable
    {
        if (count($when) === 1) {
            return $this->now->subMinutes($when[0]);
        }
        $offset = (int) explode(':', ltrim((string) config('orvello.report_utc_offset'), '+'))[0];
        [$hour, $minute] = array_map('intval', explode(':', $when[1]));

        return $this->now->addHours($offset)->startOfDay()->subDays($when[0])->setTime($hour, $minute)->subHours($offset);
    }
}
