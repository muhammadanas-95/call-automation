# Orvello Web (Next.js)

The storefront (Noor Lifestyle) and the Orvello merchant dashboard. All data comes from the
Laravel API in `../backend` — this app has no database of its own.

| App | URL |
|---|---|
| Storefront | http://localhost:3000 |
| Dashboard | http://localhost:3000/dashboard |

## Setup

Start the backend first (see `../backend/README.md`), then:

```bash
npm install
cp .env.example .env.local   # ORVELLO_API_URL + the same ORVELLO_DASHBOARD_TOKEN as the backend
npm run dev
```

`npm run build` needs the backend running, because product pages are pre-rendered from the catalog.

## How it talks to Laravel

- `src/lib/api.ts` is the only place that calls the backend. It is server-only, so the
  dashboard token never reaches the browser.
- The catalog is cached for a minute (`"use cache"`); dashboard data is always fresh.
- Checkout posts to `src/app/api/orders/route.ts`, which forwards to Laravel and maps
  validation errors back onto the form.
- Dashboard status buttons are Server Actions (`src/app/dashboard/actions.ts`).

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · Motion · Recharts · Lucide icons
