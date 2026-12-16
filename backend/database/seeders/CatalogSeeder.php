<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Seeder;

class CatalogSeeder extends Seeder
{
    /** Image paths are served by the storefront (Next.js /public). */
    private const CATEGORIES = [
        ['slug' => 'electronics', 'name' => 'Electronics', 'blurb' => 'Smart gadgets & audio', 'image' => '/img/products/headphones.jpg'],
        ['slug' => 'men', 'name' => 'Men', 'blurb' => 'Tailored & casual wear', 'image' => '/img/cat-men.jpg'],
        ['slug' => 'women', 'name' => 'Women', 'blurb' => 'Festive & everyday', 'image' => '/img/products/saree.jpg'],
        ['slug' => 'accessories', 'name' => 'Accessories', 'blurb' => 'Bags, wallets & more', 'image' => '/img/products/tote.jpg'],
        ['slug' => 'home', 'name' => 'Home & Living', 'blurb' => 'Decor for every room', 'image' => '/img/cat-home.jpg'],
    ];

    private const PRODUCTS = [
        ['pulse-smartwatch', 'electronics', 'Pulse S8 Smartwatch', 4499, 5999, 'smartwatch', 4.6, 312, 'Bestseller',
            'A bright AMOLED display, Bluetooth calling and 7-day battery life. Tracks heart rate, sleep, SpO2 and 100+ workout modes.',
            ['1.9" AMOLED display', 'Bluetooth calling', '7-day battery', 'IP68 water resistant']],
        ['studio-headphones', 'electronics', 'Studio Wireless Headphones', 5999, 7499, 'headphones', 4.7, 188, null,
            'Over-ear headphones with deep bass, soft memory-foam cushions and active noise cancellation for long listening sessions.',
            ['Active noise cancellation', '40-hour playtime', 'Fast USB-C charging', 'Foldable design']],
        ['airflow-earbuds', 'electronics', 'AirFlow TWS Earbuds', 2799, 3999, 'earbuds', 4.4, 521, 'Hot',
            'Compact true-wireless earbuds with crystal-clear calls, touch controls and a pocket-sized charging case.',
            ['Bluetooth 5.3', '30 hours with case', 'ENC call mic', 'Touch controls']],
        ['orbit-watch', 'electronics', 'Orbit Round Smartwatch', 3799, null, 'round-watch', 4.3, 97, 'New',
            'A minimal round smartwatch with a soft silicone strap, notifications and fitness tracking.',
            ['Round 1.4" display', 'Message notifications', 'Heart-rate tracking', '10-day battery']],
        ['navy-suit', 'men', 'Slim Fit Navy Suit', 14999, 18500, 'suit', 4.8, 64, null,
            'A sharp two-piece suit in premium blended fabric. Perfect for weddings, office and formal events.',
            ['Two-piece set', 'Slim tailored fit', 'Breathable blend', 'Sizes 36–44']],
        ['essential-tee', 'men', 'Essential Cotton Crew Tee', 1299, 1599, 'tshirt', 4.5, 740, 'Bestseller',
            'Soft 100% combed cotton tee with a relaxed fit. A wardrobe staple you will reach for every day.',
            ['100% combed cotton', 'Pre-shrunk', 'Relaxed fit', 'Sizes S–XXL']],
        ['street-sneakers', 'men', 'Street Runner Sneakers', 4999, 6499, 'sneakers', 4.5, 233, null,
            'Lightweight everyday sneakers with a cushioned sole and breathable upper.',
            ['Cushioned EVA sole', 'Breathable mesh', 'Anti-slip grip', 'Sizes 39–45']],
        ['silk-saree', 'women', 'Embroidered Silk Saree', 8950, 11000, 'saree', 4.9, 58, 'New',
            'Rich purple silk with an intricate gold-embroidered border. Comes with an unstitched blouse piece.',
            ['Pure silk blend', 'Hand-finished border', 'Blouse piece included', 'Dry clean only']],
        ['chambray-shirt', 'women', 'Dotted Chambray Shirt', 2499, null, 'denim-shirt', 4.2, 76, null,
            'A light chambray shirt with a subtle dot print and three-quarter sleeves.',
            ['Soft chambray cotton', '3/4 sleeves', 'Regular fit', 'Sizes XS–XL']],
        ['woven-tote', 'accessories', 'Woven Leather Tote', 6499, 7999, 'tote', 4.7, 141, null,
            'A roomy hand-woven leather tote with a detachable gold chain strap.',
            ['Genuine leather', 'Detachable chain', 'Fits a 13" laptop', 'Inner zip pocket']],
        ['bifold-wallet', 'accessories', 'Vintage Leather Bifold Wallet', 1899, 2499, 'wallet', 4.6, 402, null,
            'Full-grain leather wallet that ages beautifully. Slim enough for your front pocket.',
            ['Full-grain leather', '8 card slots', 'RFID protection', 'Gift box included']],
        ['round-sunglasses', 'accessories', 'Round Metal Sunglasses', 1599, 2199, 'sunglasses', 4.4, 189, null,
            'Classic round frames in gold metal with polarized UV400 lenses.',
            ['Polarized lenses', 'UV400 protection', 'Lightweight metal frame', 'Hard case included']],
        ['commuter-backpack', 'accessories', 'Urban Commuter Backpack', 3299, 3999, 'backpack', 4.6, 267, null,
            'Water-resistant backpack with a padded laptop sleeve and a hidden anti-theft pocket.',
            ['Water-resistant', '15.6" laptop sleeve', 'Anti-theft pocket', 'USB charging port']],
        ['ceramic-cups', 'home', 'Handmade Ceramic Cup Set', 2250, null, 'ceramic-cups', 4.8, 93, null,
            'A set of four speckled stoneware cups, hand-glazed. Lovely for chai, coffee or desserts.',
            ['Set of 4', 'Hand-glazed stoneware', 'Microwave safe', '250 ml each']],
        ['floor-lamp', 'home', 'Industrial Floor Lamp', 7499, 8999, 'floor-lamp', 4.5, 51, null,
            'A matte graphite floor lamp with an adjustable head. Ideal for reading corners and lounges.',
            ['Adjustable head', 'E27 bulb holder', 'Matte metal finish', 'Foot switch']],
    ];

    public function run(): void
    {
        $categoryIds = [];
        foreach (self::CATEGORIES as $i => $c) {
            $categoryIds[$c['slug']] = Category::updateOrCreate(
                ['slug' => $c['slug']],
                [...$c, 'sort_order' => $i],
            )->id;
        }

        foreach (self::PRODUCTS as $i => [$slug, $cat, $name, $price, $compare, $img, $rating, $reviews, $badge, $desc, $highlights]) {
            Product::updateOrCreate(['slug' => $slug], [
                'category_id' => $categoryIds[$cat],
                'name' => $name,
                'price' => $price,
                'compare_at' => $compare,
                'image' => "/img/products/{$img}.jpg",
                'rating' => $rating,
                'reviews_count' => $reviews,
                'badge' => $badge,
                'description' => $desc,
                'highlights' => $highlights,
                'is_active' => true,
                'sort_order' => $i,
            ]);
        }
    }
}
