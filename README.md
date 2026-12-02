# Dinkinesh Event Management System (EEMS)

An end-to-end event ticketing, discovery, check-in, financial operations, and organizer management platform built with **Next.js App Router**, **PostgreSQL / Prisma**, **Better Auth**, **Chapa**, **Redis**, and **WebSockets**.

---

## Architecture

The codebase follows a domain-driven layout under `src/`:

- **`src/app/`**: Next.js App Router pages, server layouts, and REST route handlers (`/api/*`) organized across `(public)`, `(auth)`, and role-scoped `(app)` sections (`attendee`, `organizer`, `staff`, `admin`).
- **`src/core/`**: Cross-cutting infrastructure modules:
  - `auth/`: Better Auth configuration, password helpers, and session access.
  - `chapa/`: Chapa REST client (`initialize`, `verify`, `refund`) and strict HMAC-SHA256 webhook signature verification.
  - `db/`: Prisma client singleton (`prisma.ts`).
  - `email/`: Gmail SMTP delivery and HTML/text notification templates.
  - `http/`: Request JSON parsing (`readJsonBody`) and HTTP utilities.
  - `ops/`: Structured logger, metrics collectors, and threshold evaluators.
  - `redis/`: `ioredis` client (with `InMemoryRedis` fallback for single-node local dev), atomic sliding/fixed-window rate limiting, distributed locks, and Pub/Sub pairs.
  - `security/`: Distributed rate-limit guard (`enforceApiRateLimit`) and retention utilities.
  - `time/`: Event-timezone formatting and wall-clock parsing (`@/core/time/timezone`) via `Intl.DateTimeFormat`.
  - `ws/`: Authenticated WebSocket server (`ws`) with JWT-style HMAC tokens, expiry enforcement, and channel ACLs.
- **`src/domains/`**: Business domains, separated into schemas/validation, sub-services, and public facade `service.ts` modules:
  - `events/` (`schemas`, `store`, `management`, `structure`, `categories`, `actions`)
  - `discovery/` (`schemas`, `ranking`, `feedback`, `catalog`)
  - `ticketing/` (`schemas`, `inventory`, `reservations`, `payments`, `transfers`)
  - `payments/` (`schemas`, `settlements`, `refunds`, `disputes`)
  - `checkin/` (HMAC-signed QR payload generation/verification and offline sync)
  - `notifications/` (`schemas`, `adapters`, `preferences`, `delivery`)
  - `integrations/` (`schemas`, `adapters`, `endpoints`, `outbox`, `inbound`)
  - `identity/`, `moderation/`, `compliance/`, `analytics/`
- **`src/workers/`**: Background job runner (`runner.ts`) protected by distributed Redis locks (`acquireDistributedLock`).

---

## Prerequisites

- **Node.js 20+** and **npm**
- **PostgreSQL 15+**
- **Redis 7+** (recommended in production for multi-instance rate limiting, WebSocket Pub/Sub fan-out, and worker tick locking; falls back to single-process `InMemoryRedis` locally if `REDIS_URL` is omitted)

---

## Local Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` and fill in your local credentials:

   ```bash
   cp .env.example .env
   ```

3. **Run database migrations and generate Prisma Client:**

   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

4. **Seed development data (optional):**

   Idempotent seed (upserts core records without wiping existing data):

   ```bash
   npm run db:seed
   ```

   To wipe and rebuild the local development database explicitly (blocked when `NODE_ENV=production`):

   ```bash
   npm run db:seed -- --reset
   ```

   > Provide `SEED_USER_PASSWORD` in `.env` if you want deterministic local passwords on seeded accounts; otherwise ephemeral random passwords are generated at seed runtime.

5. **Run the application, worker, and WebSocket server:**

   ```bash
   # Web application (http://localhost:3000)
   npm run dev

   # Background worker (notifications, webhook outbox, payment/refund reconciliation, holds expiry)
   npm run worker

   # Realtime check-in WebSocket server (ws://localhost:3001)
   npm run ws
   ```

---

## Environment Variables

All supported variables are documented in [`.env.example`](./.env.example). Key groups:

| Variable | Purpose | Notes |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | Required for runtime DB persistence & migrations |
| `REDIS_URL` | Redis connection string | Enables multi-instance rate limits, WS Pub/Sub, worker locking |
| `BETTER_AUTH_SECRET` | Session & token HMAC secret | **Required (min 32 chars)** in production |
| `CHECKIN_QR_SECRET` | Dedicated secret for ticket QR HMACs | Defaults to `BETTER_AUTH_SECRET` if unset |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` | Public origin URLs | Default `http://localhost:3000` |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `CHAPA_BASE_URL` | Chapa payment & webhook credentials | Required for live payment/refund flows |
| `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD` | Gmail SMTP transport credentials | Required for email notifications |
| `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_AUTH_TOKEN` | SMS gateway webhook config | SMS fails closed (`PROVIDER_NOT_CONFIGURED`) if unset |
| `PUSH_WEBHOOK_URL`, `PUSH_WEBHOOK_AUTH_TOKEN` | Push gateway webhook config | Push fails closed (`PROVIDER_NOT_CONFIGURED`) if unset |
| `WS_PORT`, `WS_ALLOWED_ORIGIN` | WebSocket bind port & allowed origins | Supports comma-separated origins |
| `SEED_ALLOW_RESET`, `SEED_USER_PASSWORD` | Development seeding controls | Destructive resets are blocked in `production` |

---

## Database & Migrations

- Schema definitions live in `prisma/schema.prisma`.
- Always create new forward migrations (`npx prisma migrate dev --name <change>`) instead of editing already-applied migration files.
- Notable integrity constraints:
  - `Event.category` indexed for category filtering on discovery and homepage pills.
  - Partial unique index `PaymentAttempt_one_active_per_order_idx` preventing concurrent active (`INITIATED`, `PENDING_PROVIDER`, `REQUIRES_ACTION`, `PROCESSING`) payment attempts per order.
  - Lease lock columns (`lockedAt`, `lockedBy`) on `NotificationDelivery` and `WebhookOutboxEvent` enabling safe atomic `updateMany` job claiming across worker replicas.

---

## Payments & Refunds Reliability

- Checkout reservations lock event and ticket class rows (`SELECT ... FOR UPDATE`) and verify `sold + activeHolds + blocked <= capacity`.
- Only one active `PaymentAttempt` is allowed per order at a time (enforced via row locking + partial unique index).
- Late failure callbacks cannot downgrade already `COMPLETED` or `CANCELLED` orders, terminal attempts, or orders with a captured sibling attempt.
- Refund execution computes remaining balance across `[REQUESTED, PROCESSING, COMPLETED]` refunds under an order lock before calling Chapa, preventing concurrent over-refunds. Provider request failures transition `PaymentAttempt` / `Refund` rows cleanly to `FAILED`, while background reconciliation (`reconcilePendingPayments`, `reconcilePendingRefunds`) recovers stale interrupted attempts.

---

## Notifications & Background Workers

- `src/workers/runner.ts` acquires a distributed Redis lock (`events:worker:tick:lock`) on each tick so horizontally scaled workers do not execute duplicate sweeps concurrently.
- Notification deliveries and outbound webhook events are claimed via atomic conditional updates (`lockedAt IS NULL OR lockedAt < expiredCutoff`) with 5-minute leases and exponential backoff retries.
- Email (`GMAIL_SMTP`) and In-App notifications run natively; SMS and Push channels require explicit webhook gateways (`SMS_WEBHOOK_URL` / `PUSH_WEBHOOK_URL`) and report `PROVIDER_NOT_CONFIGURED` rather than silently succeeding when unconfigured.

---

## Testing & CI

Run verification checks locally:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Automated GitHub Actions CI runs in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) on pushes to `main` and all pull requests (`npm ci`, `prisma generate`, ESLint, TypeScript typecheck, unit tests, and Next.js production build).

---

## Deployment

1. Provision PostgreSQL 15+ and Redis 7+ and set all required production environment variables (`BETTER_AUTH_SECRET`, `DATABASE_URL`, `REDIS_URL`, `CHAPA_*`, SMTP credentials, `WS_ALLOWED_ORIGIN`).
2. Apply migrations cleanly during release (`npx prisma migrate deploy`) — **never** run destructive database resets in production.
3. Build and run:
   - Web server: `npm run build && npm run start`
   - Background worker process: `npm run worker`
   - WebSocket realtime server: `npm run ws`
