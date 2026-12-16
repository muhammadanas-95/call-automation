# Orvello API (Laravel)

Backend for Orvello: catalog, COD orders, order confirmation status and dashboard stats.
MySQL database, consumed by the Next.js app in `../orvello`.

## Setup

Requirements: PHP 8.2+, Composer, MySQL / MariaDB (XAMPP works).

```bash
composer install
cp .env.example .env        # then set DB_* and ORVELLO_DASHBOARD_TOKEN
php artisan key:generate
php artisan migrate --seed  # tables + product catalog + a month of demo orders and calls
php artisan demo:reset      # later: replace the demo data with a fresh month ending now (--all wipes real orders too)
php artisan serve --port=8000
```

On Windows, start it with `powershell -File dev/serve.ps1` instead: it turns on OPcache for this process only
(`dev/php/opcache.ini`), which makes each request ~4x faster (0.4 s → 0.1 s). `php artisan serve` handles one
request at a time, so slow requests queue up behind the dashboard's auto-refresh.

Tests (in-memory SQLite, no MySQL needed): `php artisan test`

## API

All responses are JSON wrapped in `data`. Validation errors return `422` with Laravel's `errors` object.

### Storefront (public)

| Method | Path | |
|---|---|---|
| GET | `/api/storefront/categories` | Categories with product counts |
| GET | `/api/storefront/products` | Active products |
| GET | `/api/storefront/products/{slug}` | One product |
| POST | `/api/storefront/orders` | Place a COD order (rate-limited 10/min per shopper IP) |
| GET | `/api/storefront/orders/{orderNumber}?token=` | Customer's own receipt (masked phone, no address) |

`POST /orders` body: `name, phone, city, address, notes?, items[{product_id, quantity}]`.
Prices are always taken from the database; phone numbers are normalised to `+92…`.

### Dashboard (requires `Authorization: Bearer ORVELLO_DASHBOARD_TOKEN`)

| Method | Path | |
|---|---|---|
| GET | `/api/dashboard/overview?days=14` | KPIs, daily series, top cities |
| GET | `/api/dashboard/orders?status=&q=&limit=&queue=due\|held` | List / filter / search orders; `due` = retry call due now, `held` = on hold |
| GET | `/api/dashboard/orders/{id}` | Order with items, activity and calls, plus `customer` (their record from other orders) |
| PATCH | `/api/dashboard/orders/{id}/status` | `{status: pending\|confirmed\|cancelled, reason?, address?, phone?}` |
| POST | `/api/dashboard/orders/{id}/calls` | Voice service reports a finished call (multipart: times, outcome, language, transcript JSON, `recording` WAV) |
| POST | `/api/dashboard/orders/{id}/release` | Take an order off hold |
| GET | `/api/dashboard/calls/{id}/recording` | The call's stereo WAV (customer left, agent right); supports Range |
| GET | `/api/dashboard/analytics?days=7\|30\|90` | Daily orders by status, confirmation rate, call outcomes, first-call resolution, calls by hour, `savings` (orders cancelled before shipping × `ORVELLO_RETURN_COST_PER_PARCEL`, default Rs 500) |
| GET | `/api/dashboard/customers?q=&filter=flagged\|repeat` | Customers (grouped by phone) with their record |
| GET | `/api/dashboard/customers/{923…}` | Customer profile: totals, orders, calls |
| POST / DELETE | `/api/dashboard/customers/{923…}/block` | Block (`{reason}`; holds their open and future orders) / unblock |
| GET | `/api/dashboard/notifications` | Finished calls, new orders, holds, exhausted retries |

**Retries** (`config/orvello.php` → `calls`): a call that ends without a decision schedules the next one 30 min later,
then 2 h later; after 3 calls the order is flagged for a manual follow-up. Nothing dials automatically yet: calls are
started from the dashboard until a phone provider (Twilio/Plivo) is connected.

**Risk**: a customer with 3 failed orders (cancelled, wrong number, or 3 calls without a decision) is flagged, and
their new orders go on hold; blocked customers too. Held orders can't be called until released.

The token is a stop-gap until merchant accounts exist; only the Next.js server holds it.

## Code map

```
app/Enums/OrderStatus.php                 pending / confirmed / cancelled
app/Services/OrderService.php             place() and updateStatus() — the core order logic
app/Services/OrderStatsService.php        dashboard KPIs, daily series, cities
app/Support/PakistaniPhone.php            03XX… → +923XX…
app/Http/Requests/                        validation + customer-facing messages
app/Http/Resources/                       JSON shapes the frontend consumes
app/Http/Controllers/Api/{Storefront,Dashboard}/
app/Http/Middleware/EnsureDashboardToken.php
database/migrations/2026_11_10_*          categories, products, orders, order_items, order_events
database/seeders/                         CatalogSeeder (product catalog), DemoSeeder (replays demo orders and calls through the services)
app/Console/Commands/DemoReset.php        php artisan demo:reset
app/Services/WhatsApp/                    WhatsApp flow: WhatsAppService, CustomerReply (parses 1/2/UPDATE), WhatsAppTexts, GreenApiGateway
app/Console/Commands/WhatsAppRun.php      php artisan whatsapp:run — sends queued messages, reads replies, reminders
```
