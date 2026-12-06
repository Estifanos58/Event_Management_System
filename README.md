# Dinkinesh — Event Management & Ticketing Platform

**Dinkinesh** is an end-to-end event management, discovery, ticketing, multi-provider payment, and venue check-in platform built with **Next.js App Router**, **PostgreSQL / Prisma**, **Redis**, **Better Auth**, **Chapa** (plus **Telebirr**, **CBE Birr**, and **SantimPay**), and **WebSockets**.

---

## Key Capabilities

- **Public Event Discovery & SEO**: Server-rendered landing page (`/`), multi-filter directory (`/discover`), event detail pages (`/discover/[eventId]`), dynamic `sitemap.xml` & `robots.txt`, Open Graph/Twitter metadata, and Schema.org JSON-LD (`Organization`, `WebSite`, `Event`, `BreadcrumbList`).
- **Event Authoring & Lifecycle Governance**: Multi-session programs (`EventSession`), venue modes (`PHYSICAL`, `VIRTUAL`, `HYBRID`), interactive venue layouts (`venueLayout`), gate/tier access rules (`GateTicketClassAccess`), and a guarded approval workflow (`DRAFT` → `IN_REVIEW` → `APPROVED` → `PUBLISHED` → `LIVE` → `COMPLETED` / `POSTPONED` / `CANCELLED` / `ARCHIVED`).
- **Atomic Ticketing & Reservations**: Row-locked (`SELECT ... FOR UPDATE`) inventory holds, waitlist queues (`WaitlistEntry`), ticket transfers (`TicketTransfer`), and order checkout with idempotency keys.
- **Multi-Provider Payments & Refunds**: Live HTTP integrations for **Chapa**, **Telebirr**, **CBE Birr**, and **SantimPay** with HMAC-SHA256 webhook verification, replay protection, single-active-attempt DB enforcement (`PaymentAttempt_one_active_per_order_idx`), and automated Chapa refund reconciliation.
- **Signed QR Passes & Offline Gate Check-In**: Versioned HMAC-SHA256 QR tokens (`emsqr1.<payload>.<sig>`), `FOR UPDATE NOWAIT` duplicate-scan protection, offline batch sync (`syncOfflineCheckIns`, up to 500 scans), and real-time WebSocket gate metrics.
- **Role-Scoped Workspaces & Security**: Better Auth sessions with switchable contexts (`PLATFORM`, `ORGANIZATION`, `EVENT`, `PERSONAL`), 14 granular permissions, organization KYC gating, immutable `AuditEvent` triggers, moderation bans/appeals, and GDPR-aligned data export/deletion workflows.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Framework & UI** | Next.js `16.2.2` (App Router, `standalone` output), React `19.2`, TypeScript `5`, Tailwind CSS `4`, Motion, Lucide, Recharts |
| **Database & ORM** | PostgreSQL 15+, Prisma `6.19.3` |
| **Authentication** | Better Auth `1.5.6` (Email/Password + Prisma adapter + context-scoped `RoleBinding`s) |
| **Caching, Locks & Pub/Sub** | Redis 7+ via `ioredis` (`InMemoryRedis` fallback in non-production dev/test) |
| **Realtime** | `ws` (`8.20`) WebSocket server on port `3001` with HMAC token auth & channel ACLs |
| **Payments** | Chapa (checkout + verify + refund), Telebirr, CBE Birr, SantimPay |
| **Email & Notifications** | Nodemailer (Gmail SMTP), In-App store, configurable SMS & Push webhooks |
| **Testing & Tooling** | Node/TSX test runner (`tsx --test`), ESLint `9`, TypeScript `tsc --noEmit`, GitHub Actions CI |

---

## System Architecture

```mermaid
flowchart LR
    Clients["Public Web · App Workspaces · Gate PWA"] --> Proxy["src/proxy.ts (Trace IDs & Auth Gate)"]
    Proxy --> Next["Next.js App Router (Pages & /api/*)"]
    Next --> Domains["src/domains/* (11 Business Domains)"]
    Domains --> PG[("PostgreSQL + Prisma")]
    Domains --> Redis[("Redis (Locks, Rate Limits, Replay, Pub/Sub)")]
    Domains --> Pay["Chapa · Telebirr · CBE Birr · SantimPay"]
    Redis -->|"ws:broadcast"| WS["WebSocket Server (src/core/ws/server.ts)"]
    WS <-->|"HMAC Token + Channel ACL"| Clients
    Worker["Background Worker (src/workers/runner.ts)"] -->|"Distributed Lock"| Redis
    Worker --> PG
    Worker --> Email["Gmail SMTP & Webhooks"]
```

### Detailed Documentation
- [System Architecture & Deployment Diagrams](docs/architecture.md)
- [Database Schema & Complete PostgreSQL ER Diagram](docs/database-erd.md)
- [Authentication, Authorization, Security & Compliance](docs/auth-and-security.md)
- [Core Workflows & Sequence Diagrams](docs/workflows.md)

---

## Repository Structure

```text
├── prisma/
│   ├── schema.prisma          # 39 PostgreSQL models & enums
│   └── migrations/            # Forward SQL migrations & partial/composite indexes
├── public/                    # Static icons, PWA service worker (sw.js), photography
├── Seed/                      # Idempotent & --reset demo seed scripts + fixture assertions
├── docs/                      # Architecture, ERD, auth/security, and workflow diagrams
├── tests/                     # Integration & unit test suites
└── src/
    ├── proxy.ts               # Correlation/trace IDs & session protection middleware
    ├── app/                   # Next.js App Router
    │   ├── (public)/          # Public pages (/discover, /discover/[eventId], /about, /contact)
    │   ├── (auth)/            # /login, /register, /onboarding (noindex)
    │   ├── (app)/             # Role-scoped workspaces: attendee, organizer, staff, admin (noindex)
    │   ├── api/               # REST route handlers (/api/auth, /api/discovery, /api/events, /api/payments, ...)
    │   ├── robots.ts          # Dynamic robots.txt rules
    │   ├── sitemap.ts         # Dynamic XML sitemap for public eligible events
    │   └── manifest.ts        # PWA Web App Manifest
    ├── core/                  # Infrastructure: auth, chapa, db, email, observability, ops, redis, security, time, ws
    ├── domains/               # Domain-driven business logic:
    │   │                      # analytics, checkin, compliance, discovery, events, identity,
    │   │                      # integrations, moderation, notifications, payments, ticketing
    ├── components/            # UI components (public, attendee, organizer, staff, admin, seo, venue, ui)
    ├── lib/                   # Shared utilities (event-cover.ts, seo.ts)
    └── workers/runner.ts      # Distributed-locked 60s background maintenance runner
```

---

## Implementation Status & Known Limitations

All core event, discovery, reservation, Chapa payment, QR check-in, moderation, audit, and worker pipelines are implemented. The following capabilities are **partial or webhook-delegated** in the current codebase:

- **Refunds on Non-Chapa Providers**: Only `CHAPA` implements `initiateRefund`, `verifyRefund`, and `cancelTransaction` (`supportsRefunds: true`). `TELEBIRR`, `CBE_BIRR`, and `SANTIMPAY` set `supportsRefunds: false` and return `422` on automated refund requests (requiring manual/offline disbursement). `reconcilePendingRefunds` targets `CHAPA` only.
- **Apple Wallet `.pkpass` Signing**: `src/domains/ticketing/wallet.ts` generates structured pass JSON, SHA-256 manifest hashes, and an internal HMAC (`manifestHmacSha256`), but does not package or PKCS#7-sign a binary `.pkpass` archive.
- **SMS & Push Notifications**: `src/domains/notifications/adapters.ts` dispatches JSON payloads to `SMS_WEBHOOK_URL` and `PUSH_WEBHOOK_URL`. When unconfigured, deliveries fail closed with `PROVIDER_NOT_CONFIGURED` (no native Twilio/FCM/APNs SDK).
- **Promo Codes & Blocked Inventory**: `computeOrderTotals` in `src/domains/ticketing/inventory.ts` applies a flat 10% discount when any non-empty `promoCode` string is passed (no promo code table), and `blocked` inventory is currently `0`.
- **Non-Production Fallbacks**: When `REDIS_URL` or `DATABASE_URL` is omitted in `development`/`test`, `src/core/redis/client.ts` uses `InMemoryRedis` and `src/core/db/prisma.ts` uses a no-op mock proxy. In `production` runtime, both `REDIS_URL` and `BETTER_AUTH_SECRET` (>= 32 chars) are strictly required.

---

## Local Development Setup

### Prerequisites
- **Node.js 20+** and **npm**
- **PostgreSQL 15+**
- **Redis 7+** (optional locally — falls back to `InMemoryRedis`; **mandatory in production**)

### 1. Install Dependencies
```bash
npm install
```
(`postinstall` automatically runs `prisma generate`.)

### 2. Configure Environment Variables
Create a `.env` file in the repository root. Key variables validated by `src/core/env.ts`:

| Variable | Purpose | Notes |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | Required for runtime DB persistence & migrations |
| `REDIS_URL` | Redis connection string | **Required in production**; `InMemoryRedis` fallback locally |
| `BETTER_AUTH_SECRET` | Session, WS token & fallback QR HMAC secret | **Required (min 32 chars)** in production |
| `CHECKIN_QR_SECRET` | Dedicated HMAC secret for `emsqr1` QR tokens | Falls back to `BETTER_AUTH_SECRET` if unset |
| `BETTER_AUTH_URL` | Better Auth canonical origin | Default `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Public origin for client auth, canonicals & sitemap | Default `http://localhost:3000` |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `CHAPA_BASE_URL` | Chapa payment & webhook credentials | `CHAPA_BASE_URL` defaults to `https://api.chapa.co/v1` |
| `TELEBIRR_*`, `CBE_BIRR_*`, `SANTIMPAY_*` | Ethiopian mobile/bank payment gateway credentials | Optional; each provider checks config before use |
| `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD` | Gmail SMTP transport for email notifications | Optional; `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS`, `EMAIL_REPLY_TO` |
| `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_AUTH_TOKEN` | Outbound SMS gateway webhook | Optional; fails closed (`PROVIDER_NOT_CONFIGURED`) if unset |
| `PUSH_WEBHOOK_URL`, `PUSH_WEBHOOK_AUTH_TOKEN` | Outbound Push gateway webhook | Optional; fails closed (`PROVIDER_NOT_CONFIGURED`) if unset |
| `WS_PORT`, `WS_ALLOWED_ORIGIN` | WebSocket bind port & allowed origins (comma-separated) | Defaults: `3001` and `http://localhost:3000` |
| `SEED_ALLOW_RESET`, `SEED_USER_PASSWORD` | Demo seed controls | Destructive resets blocked in `production` |

### 3. Database Setup, Migrations & Safe Seeding

```bash
# Generate Prisma Client
npm run db:generate

# Apply forward migrations
npx prisma migrate deploy
# Or in local development:
# npm run db:migrate

# Idempotent demo seed (upserts core fixtures without wiping data)
npm run db:seed

# Explicit local reset & reseed (blocked when NODE_ENV=production)
npm run db:seed -- --reset
```

> **Note:** Set `SEED_USER_PASSWORD` in `.env` for deterministic local demo passwords; otherwise non-production defaults to `DinkineshDemo2026!`.

### 4. Run Application Processes

```bash
# 1. Next.js web application (http://localhost:3000)
npm run dev

# 2. Background worker (notifications, webhook outbox, refund reconciliation, holds expiry)
npm run worker

# 3. Realtime check-in WebSocket server (ws://localhost:3001)
npm run ws
```

---

## Testing, Validation & CI

Run the full local verification suite from `package.json`:

```bash
npm run db:generate     # Generate Prisma Client
npx prisma validate     # Validate schema.prisma
npm run lint            # ESLint
npm run typecheck       # TypeScript (tsc --noEmit)
npm test                # Run all 10 unit/integration test suites via tsx --test
npm run validate:phase15 # Phase 15 operational & security validation checks
npm run build           # Production Next.js build
```

GitHub Actions CI (`.github/workflows/ci.yml`) runs on every push to `main` and pull request with PostgreSQL 16 and Redis 7 services: `npm ci`, `prisma generate`, `prisma migrate deploy`, `npm run db:seed`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

---

## Deployment

1. Provision **PostgreSQL 15+** and **Redis 7+** and configure all production environment variables (`DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `WS_ALLOWED_ORIGIN`, payment & SMTP credentials).
2. Run `npx prisma migrate deploy` during release — **never** run `--reset` in production.
3. Build and run the three runtime processes:
   - **Web server**: `npm run build && npm run start`
   - **Background worker**: `npm run worker`
   - **WebSocket server**: `npm run ws`
