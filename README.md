# Orvello AI

**An AI voice agent that confirms cash-on-delivery (COD) orders for online stores, in English, Urdu and Roman Urdu.**

Unconfirmed COD orders often come back as returns, and the store pays for the shipping. Orvello contacts the customer
before the parcel ships, confirms, updates or cancels the order, and records the result in a merchant dashboard.

> **Status:** working demo. Calls are started from the dashboard and run in the browser or over WhatsApp.
> Automatic phone dialling (Twilio/Plivo) is not connected yet.

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Setup](#setup)
- [Run the project](#run-the-project)
- [Try it](#try-it)
- [WhatsApp setup (optional)](#whatsapp-setup-optional)
- [Demo data](#demo-data)
- [Tests](#tests)
- [Troubleshooting](#troubleshooting)
- [Security](#security)

## Features

- **AI voice agent:** talks to customers in English, Urdu or Roman Urdu, and lets them interrupt mid-sentence
- **Safe decisions:** the LLM only interprets what the customer says; fixed rules decide whether to confirm or cancel
- **Address changes on the call:** takes the new address, reads it back and saves it to the order
- **WhatsApp confirmation:** customers reply 1 to confirm, 2 to cancel, or send UPDATE to change their details
- **Retries and risk checks:** schedules follow-up calls and holds new orders from customers with repeated failed orders
- **Merchant dashboard:** orders, call recordings, transcripts, customer history and analytics
- **Fallbacks:** if the main LLM fails, the agent switches to Groq, then to keyword rules

## How it works

1. A customer places a COD order in the storefront.
2. If WhatsApp is set up, the customer gets the order details and can confirm, cancel or update the order by replying.
3. If there is no reply, the order shows under **Calls due** in the dashboard, and the merchant starts the AI call.
4. The agent speaks to the customer, and the order is updated as soon as the customer decides.
5. The recording, transcript and result are saved on the order page.

## Tech stack

| Folder | What it does | Built with | Port |
|---|---|---|---|
| [`backend/`](backend/README.md) | API: products, orders, calls, customers, WhatsApp | Laravel 12, MySQL | 8000 |
| [`orvello/`](orvello/README.md) | Storefront and merchant dashboard | Next.js 16, React 19, TypeScript, Tailwind CSS 4 | 3000 |
| [`voice/`](voice/README.md) | AI voice agent | FastAPI, LangGraph, OpenAI, Groq Whisper, ElevenLabs | 8001 |

Each folder has its own README with more detail.

## Setup

The commands below are for **Windows PowerShell**. On macOS or Linux, use `cp` instead of `copy`, `npm` instead of
`npm.cmd`, and `.venv/bin/python` instead of `.\.venv\Scripts\python.exe`.

### 1. Install the requirements

- [PHP 8.2+](https://www.php.net/downloads) and [Composer](https://getcomposer.org)
- MySQL ([XAMPP](https://www.apachefriends.org) includes both PHP and MySQL)
- [Node.js 20.9+](https://nodejs.org)
- [Python 3.11+](https://www.python.org/downloads/)
- [Git](https://git-scm.com)

Then change these settings in your `php.ini`:

| Setting | Value | Why |
|---|---|---|
| `extension` | `pdo_mysql` | Lets PHP use MySQL |
| `curl.cainfo` and `openssl.cafile` | Full path to a downloaded [cacert.pem](https://curl.se/docs/caextract.html) | Lets PHP reach HTTPS APIs |
| `upload_max_filesize` and `post_max_size` | `64M` | Lets call recordings be saved |

### 2. Download the code

```powershell
git clone https://github.com/muhammadanas-95/call-automation.git
cd call-automation
```

### 3. Set up the backend

Start MySQL first (in XAMPP, press **Start** next to MySQL). Then:

```powershell
cd backend
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate
php artisan db:seed --class=CatalogSeeder
cd ..
```

Answer **yes** if `migrate` offers to create the `orvello` database. If your MySQL user is not `root` with an empty
password, set `DB_USERNAME` and `DB_PASSWORD` in `backend/.env` before running `migrate`.

### 4. Set up the website and dashboard

```powershell
cd orvello
npm.cmd ci
copy .env.example .env.local
cd ..
```

### 5. Set up the voice agent

```powershell
cd voice
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
cd ..
```

### 6. Add your keys

Create two random strings by running this command twice:

```powershell
php -r "echo bin2hex(random_bytes(24));"
```

Put them in the env files. The same value must be used everywhere in a row:

| Secret | `backend/.env` | `orvello/.env.local` | `voice/.env` |
|---|---|---|---|
| First string | `ORVELLO_DASHBOARD_TOKEN` | `ORVELLO_DASHBOARD_TOKEN` | `ORVELLO_DASHBOARD_TOKEN` |
| Second string | not needed | `VOICE_CALL_SECRET` | `CALL_TOKEN_SECRET` |

Then add your API keys to `voice/.env`:

| Setting | Needed? | Where to get it | Used for |
|---|---|---|---|
| `GROQ_API_KEY` | Yes | [console.groq.com](https://console.groq.com) | Speech to text, and the backup LLM |
| `OPENAI_API_KEY` | Optional (paid) | [platform.openai.com](https://platform.openai.com/api-keys) | The main LLM. Without it, Groq is used |
| `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` | For spoken replies | [elevenlabs.io](https://elevenlabs.io) | The agent's voice. Without them, replies are text only |
| `STORE_NAME` | Optional | Your choice | The store name the agent says on calls |

## Run the project

Make sure MySQL is running. Then open **three terminals** in the project folder and keep them all open.

**Terminal 1: backend**

```powershell
cd backend
php artisan serve --host=127.0.0.1 --port=8000
```

**Terminal 2: voice agent**

```powershell
cd voice
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

**Terminal 3: website and dashboard**

```powershell
cd orvello
npm.cmd run dev
```

| Page | Address |
|---|---|
| Storefront | http://localhost:3000 |
| Dashboard | http://localhost:3000/dashboard |
| Voice agent status | http://127.0.0.1:8001/health |

## Try it

1. Open the storefront and place an order. Use a Pakistani mobile number, such as `0300 1234567`.
2. Open the dashboard and sign in with the demo account: `demo@orvello.ai` / `orvello-demo`.
3. Open the order and press **Start AI call**.
4. Allow the microphone and answer the agent. Headphones work best, because they prevent echo.

## WhatsApp setup (optional)

1. Create an instance on [green-api.com](https://green-api.com). The free Developer plan allows up to 3 chats.
2. Link a **spare** WhatsApp number by scanning the QR code. GREEN-API is unofficial, so do not use the store's main number.
3. Add these lines to `backend/.env`:

   ```
   WHATSAPP_DRIVER=greenapi
   GREEN_API_URL=https://XXXX.api.greenapi.com
   GREEN_API_INSTANCE_ID=your-instance-id
   GREEN_API_TOKEN=your-token
   ```

4. To make AI calls over WhatsApp too, add the three `GREEN_API_*` lines to `orvello/.env.local`.
5. Open a fourth terminal and keep this running:

   ```powershell
   cd backend
   php artisan whatsapp:run
   ```

What the customer can do:

| Customer action | Result |
|---|---|
| Replies `1`, or words like *haan* or *ok* | The order is confirmed |
| Replies `2`, or words like *cancel* or *nahi* | The order is cancelled |
| Sends `UPDATE` with the new details | The order is updated and sent again |
| Does not reply for 15 minutes | A reminder is sent, and the order then becomes due for an AI call |
| Makes no decision after 3 calls | The order goes on hold, and the customer is told on WhatsApp |

The `UPDATE` message looks like this. Only the lines to change are needed:

```
UPDATE
Address: House no, street, area
City: Your city
Phone: 03XXXXXXXXX
```

## Demo data

To fill the dashboard with a month of sample orders and calls:

```powershell
cd backend
php artisan demo:reset
```

Running it again replaces only the demo data and keeps orders you placed yourself.
**Warning:** `php artisan demo:reset --all` deletes every order, call and recording.

## Tests

```powershell
cd backend
php artisan test

cd ..\voice
.\.venv\Scripts\python.exe -m pytest
```

The tests need no MySQL database and no API keys.

## Troubleshooting

| Problem | What to check |
|---|---|
| The store shows no products | The backend is running, and you ran the `CatalogSeeder` command in step 3 |
| The dashboard shows errors | `ORVELLO_DASHBOARD_TOKEN` is the same in all three env files. Restart all three terminals after a change |
| The call does not connect | The voice agent is running, and `VOICE_CALL_SECRET` matches `CALL_TOKEN_SECRET` |
| The agent replies in text but has no voice | `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` are set, and your ElevenLabs plan can use that voice |
| The agent does not understand speech | `GROQ_API_KEY` is set. Open the `/health` page to see what is active |
| Recordings are not saved | `upload_max_filesize` and `post_max_size` are `64M` in `php.ini` |
| PHP reports an SSL certificate error | `curl.cainfo` and `openssl.cafile` point to `cacert.pem` |

## Security

- API keys and passwords belong only in `.env` and `.env.local`. Git ignores these files, so never commit them.
- The demo login above is public. Before hosting the dashboard online, set your own `DEMO_EMAIL`, `DEMO_PASSWORD` and
  `SESSION_SECRET` in `orvello/.env.local`.
- Call recordings are ignored by Git and stay on your own computer.
