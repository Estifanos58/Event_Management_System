# Neon PostgreSQL & Scheduled Maintenance Guide

This guide explains how to configure Neon PostgreSQL and external scheduled maintenance so the database can enter its automatic idle suspension state when there is no user traffic.

## 1. Environment Variables

Set these variables in your hosting environment:

| Variable | Purpose | Recommended Neon Value |
| --- | --- | --- |
| `DATABASE_URL` | Runtime pooled application traffic | Neon **pooled** connection string (`...-pooler.<region>.aws.neon.tech/...`) |
| `DIRECT_URL` | Prisma migrations & schema commands | Neon **direct** (unpooled) connection string (`...<region>.aws.neon.tech/...`) |
| `PRISMA_CONNECTION_LIMIT` | Optional override for per-instance pool size | `5` (default) |
| `PRISMA_POOL_TIMEOUT` | Optional override for pool acquire timeout (seconds) | `20` (default) |
| `CRON_SECRET` | Bearer / `x-cron-secret` auth for `POST /api/internal/maintenance` | Random string, >= 32 chars |

> Note: `src/core/db/prisma.ts` automatically appends `pgbouncer=true` when it detects a Neon `-pooler.` hostname, along with conservative `connection_limit`, `pool_timeout`, and `connect_timeout` defaults if not already present in `DATABASE_URL`.

## 2. Recommended Maintenance Schedules

The permanent 60-second polling worker loop has been replaced with a **one-shot task runner** (`src/workers/runner.ts`) and a **secured HTTP endpoint** (`POST /api/internal/maintenance?task=<name>`). Each task uses its own Redis distributed lock (`events:worker:<task>:lock`) so overlapping runs are skipped safely.

| Task | CLI Command | HTTP Trigger | Recommended Frequency | Purpose |
| --- | --- | --- | --- | --- |
| `integrations` | `npm run worker:integrations` | `POST /api/internal/maintenance?task=integrations` | Every 10–15 min (only when webhooks are active) | Deliver due outbound webhook outbox events |
| `ticketing-expire` | `npm run worker:ticketing-expire` | `POST /api/internal/maintenance?task=ticketing-expire` | Every 5–10 min (or hourly when quiet) | Expire stale reservations, transfers & waitlist claims |
| `ticketing` | `npm run worker:ticketing` | `POST /api/internal/maintenance?task=ticketing` | Every 15–30 min | Expiration + stale payment attempt reconciliation |
| `notifications` | `npm run worker:notifications` | `POST /api/internal/maintenance?task=notifications` | Every 15–30 min | Queue missing event reminders + deliver due notifications |
| `refunds` | `npm run worker:refunds` | `POST /api/internal/maintenance?task=refunds` | Every 30–60 min | Reconcile pending Chapa refunds |
| `ops` | `npm run worker:ops` | `POST /api/internal/maintenance?task=ops` | Hourly | Operational metrics snapshot, drift check & alert sweep |
| `compliance` | `npm run worker:compliance` | `POST /api/internal/maintenance?task=compliance` | Daily (e.g. `03:00 UTC`) | Expire/purge exports, redact inbound payloads, prune old notifications & webhook replay window, process deletion requests |

### One-Time Legacy QR Migration

`rotateLegacyTicketQrTokens()` is no longer executed on recurring maintenance ticks. Run it manually only when migrating legacy tickets:

```bash
npm run maintenance:rotate-qr
# Or for a single event:
npx tsx scripts/rotate-legacy-qr-tokens.ts --event=<eventId>
```

## 3. External Scheduler Examples

### Option A: External Cron Service (e.g. cron-job.org / Upstash QStash)

Send `POST` requests to your deployed app with the secret header:

```bash
curl -X POST "https://<your-app-domain>/api/internal/maintenance?task=ticketing" \
  -H "Authorization: Bearer $CRON_SECRET"
```

### Option B: System Cron / Platform Cron Jobs

Configure independent cron jobs calling the one-shot CLI commands:

```cron
*/15 * * * * npm run worker:integrations
*/15 * * * * npm run worker:ticketing
*/30 * * * * npm run worker:notifications
0 * * * *    npm run worker:refunds
0 * * * *    npm run worker:ops
0 3 * * *    npm run worker:compliance
```

### Option C: Local Development Loop Mode (Opt-In)

The default `npm run worker` runs once and exits. If you explicitly want a local dev loop:

```bash
WORKER_MODE=loop WORKER_LOOP_INTERVAL_MS=300000 npm run worker
```

## 4. Neon Dashboard Settings

1. Keep **Auto-suspend** enabled (default 5 minutes of inactivity on Neon Free plan).
2. Confirm no always-on worker service (`npm run worker`) is left running in your hosting provider.
3. Ensure `DATABASE_URL` uses the **pooled** host and `DIRECT_URL` uses the **direct** host.
4. Apply the additive index migration during deployment:
   ```bash
   npx prisma migrate deploy
   ```
