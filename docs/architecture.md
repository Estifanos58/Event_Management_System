# System Architecture

Dinkinesh (Event Management System) is a full-stack, domain-driven platform built on **Next.js App Router (16.2)**, **PostgreSQL + Prisma (6.19)**, **Redis (`ioredis`)**, **Better Auth**, **WebSockets (`ws`)**, and a **distributed background worker**.

---

## 1. Overall System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Surfaces"]
        Public["Public Web\n(/, /discover, /about, /contact)"]
        AppUI["Role-Scoped App UI\n(Attendee, Organizer, Staff, Admin)"]
        Scanner["Gate Check-In PWA\n(Online + Offline Queue)"]
    end

    subgraph WebTier["Next.js App Router (src/app & src/proxy.ts)"]
        Proxy["src/proxy.ts\nCorrelation/Trace IDs & Session Gate"]
        SSR["Server Components & Metadata\n(SSR, JSON-LD, sitemap.ts, robots.ts)"]
        API["REST Route Handlers\n(/api/auth, /api/discovery, /api/events, /api/payments, ...)"]
    end

    subgraph CoreInfra["Core Infrastructure (src/core)"]
        Auth["Better Auth\n(Email/Password + Active Context)"]
        DB["Prisma Client\n(PostgreSQL + Row Locks)"]
        Redis["Redis / InMemoryRedis\n(Rate Limit, Locks, Replay, Pub/Sub)"]
        Email["Nodemailer\n(Gmail SMTP)"]
        Ops["Observability & Ops\n(Logger, Metrics, Tracing, Alerts)"]
    end

    subgraph AsyncTier["Background & Realtime Processes"]
        Worker["Worker Runner\n(src/workers/runner.ts)\n60s Tick + Redis Lock"]
        WS["WebSocket Server\n(src/core/ws/server.ts)\nPort 3001 + Channel ACLs"]
    end

    subgraph External["External Gateways"]
        Pay["Payment Providers\n(Chapa, Telebirr, CBE Birr, SantimPay)"]
        Hooks["Outbound/Inbound Webhooks\n(SMS_WEBHOOK, PUSH_WEBHOOK, Org Endpoints)"]
    end

    Public --> Proxy
    AppUI --> Proxy
    Scanner --> Proxy
    Scanner <-->|"ws://.../ws (HMAC Token)"| WS

    Proxy --> SSR
    Proxy --> API
    SSR --> DB
    API --> Auth
    API --> DB
    API --> Redis
    API --> Pay

    Pay -->|"Signed Webhooks & Callbacks"| API
    Worker -->|"acquireDistributedLock"| Redis
    Worker --> DB
    Worker --> Email
    Worker --> Pay
    Worker --> Hooks
    API -->|"publishWsChannelEvent"| Redis
    Redis -->|"ws:broadcast Pub/Sub"| WS
```

---

## 2. Domain-Driven Backend Architecture

All business logic is organized under `src/domains/` with clear module boundaries (`schemas.ts`, domain sub-services, `errors.ts`, `types.ts`, and `service.ts` / `index.ts` facades), supported by `src/core/` infrastructure.

```mermaid
flowchart LR
    App["src/app/api/* & Server Pages"]

    subgraph Domains["src/domains/"]
        Identity["identity/\n(Permissions, Guards, Actions)"]
        Events["events/\n(Lifecycle, Sessions, Gates, Venue Layout)"]
        Discovery["discovery/\n(Catalog, Ranking, Suggestions, Feedback)"]
        Ticketing["ticketing/\n(Reservations, Inventory, Checkout, Transfers, Wallet)"]
        Payments["payments/\n(Providers Registry, Refunds, Settlements, Disputes)"]
        CheckIn["checkin/\n(QR Signing, Gate Scan, Offline Sync, Metrics)"]
        Notifications["notifications/\n(Preferences, Delivery Queue, Adapters)"]
        Integrations["integrations/\n(Webhook Endpoints, Outbox, Inbound Callbacks)"]
        Moderation["moderation/\n(Abuse Reports, Risk Cases, Bans, Appeals)"]
        Compliance["compliance/\n(Data Exports, Policy Acceptance, Deletion)"]
        Analytics["analytics/\n(Organizer & Event KPIs)"]
    end

    subgraph Core["src/core/"]
        CoreAuth["auth/"]
        CoreDB["db/prisma.ts"]
        CoreRedis["redis/client.ts"]
        CoreSec["security/ (rate-limit, webhook-replay)"]
        CoreAudit["audit/audit.ts"]
        CoreWS["ws/ (server, auth, hub, policy, publisher)"]
        CoreOps["observability/ & ops/"]
        CoreTime["time/timezone.ts"]
    end

    App --> Identity
    App --> Events
    App --> Discovery
    App --> Ticketing
    App --> Payments
    App --> CheckIn
    App --> Moderation
    App --> Compliance
    App --> Analytics

    Events --> Identity
    Ticketing --> Identity
    Ticketing --> Payments
    Ticketing --> CheckIn
    Ticketing --> Notifications
    Payments --> Notifications
    CheckIn --> CoreWS
    CheckIn --> Notifications

    Events --> CoreDB
    Ticketing --> CoreDB
    Payments --> CoreDB
    CheckIn --> CoreDB
    Notifications --> CoreDB
    Integrations --> CoreDB
    Moderation --> CoreDB
    Compliance --> CoreDB

    Identity --> CoreAuth
    Identity --> CoreAudit
    CheckIn --> CoreSec
    Integrations --> CoreSec
    Events --> CoreTime
    Ticketing --> CoreOps
```

---

## 3. Notification & Background Worker Architecture

`src/workers/runner.ts` executes a 60-second tick loop protected by a distributed Redis lock (`events:worker:tick:lock`, 55s TTL, renewed every 20s). Database work queues (`NotificationDelivery` and `WebhookOutboxEvent`) use atomic conditional `updateMany` lease claiming (`lockedAt`, `lockedBy`) with 5-minute leases and exponential backoff retries.

```mermaid
flowchart TD
    Tick["60s Interval Tick\n(src/workers/runner.ts)"] --> Lock{"Acquire Redis Lock\nevents:worker:tick:lock\n(TTL 55s, Renew 20s)"}
    Lock -->|"Lock held by another replica"| Skip["Skip Tick"]
    Lock -->|"Acquired"| Jobs["Run Maintenance Sweep"]

    subgraph Jobs["Sequential Maintenance Jobs"]
        J1["1. runIntegrationsMaintenance()\nClaim WebhookOutboxEvent (5m lease)\nSign & POST to WebhookEndpoints\nRetry w/ Backoff or DEAD_LETTER"]
        J2["2. runNotificationsMaintenance()\nClaim NotificationDelivery (5m lease)\nDispatch via IN_APP / EMAIL / SMS / PUSH\nRecord NotificationDeliveryAttempt"]
        J3["3. reconcilePendingRefunds()\nQuery stale CHAPA PROCESSING/REQUESTED refunds\nVerify via Chapa API & apply side effects"]
        J4["4. runTicketingMaintenance()\nExpire stale PENDING Reservations\nReconcile pending payment attempts"]
        J5["5. runComplianceMaintenance()\nExpire DataExportJobs past TTL\nPurge old payloads/notifications per retention"]
        J6["6. runOperationalAlertSweep()\nEvaluate thresholds (lag, drift, p95, dead-letters)"]
    end

    Jobs --> Release["Release Redis Lock\nin finally block"]
```

---

## 4. Production Deployment Architecture

```mermaid
flowchart TB
    Internet["Public Internet / Attendees / Organizers / Gate Staff"]
    LB["HTTPS / WSS Reverse Proxy & Load Balancer"]

    subgraph AppCluster["Application Tier"]
        Web1["Next.js Web Server\n(npm run start, standalone)"]
        WebN["Next.js Web Replica N"]
        WSServer["WebSocket Server\n(npm run ws, port 3001)"]
        Worker1["Background Worker\n(npm run worker)"]
        WorkerN["Background Worker Replica N"]
    end

    subgraph DataTier["Managed Data Tier"]
        PG[("PostgreSQL 15+\nPrimary Database\n(Prisma Migrations)")]
        Redis[("Redis 7+\nRate Limits, Locks,\nReplay Cache, Pub/Sub")]
    end

    subgraph ExternalServices["External Integrations"]
        Chapa["Chapa / Telebirr / CBE Birr / SantimPay"]
        SMTP["Gmail SMTP (Nodemailer)"]
        Webhooks["Organizer & SMS/Push Webhooks"]
    end

    Internet --> LB
    LB -->|"HTTP/HTTPS"| Web1
    LB -->|"HTTP/HTTPS"| WebN
    LB -->|"WSS /ws"| WSServer

    Web1 & WebN --> PG
    Web1 & WebN --> Redis
    Web1 & WebN --> Chapa

    WSServer <-->|"Pub/Sub ws:broadcast"| Redis

    Worker1 & WorkerN --> PG
    Worker1 & WorkerN -->|"Distributed Lock"| Redis
    Worker1 & WorkerN --> Chapa
    Worker1 & WorkerN --> SMTP
    Worker1 & WorkerN --> Webhooks
```
