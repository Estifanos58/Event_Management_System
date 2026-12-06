# Core Workflows & Sequence Diagrams

This document details the implemented workflows across event management, discovery, ticketing, payments, refunds, QR check-in, and role operations.

---

## 1. Event Creation, Review, Approval & Publishing Workflow

Implemented in `src/domains/events/lifecycle.ts` and `src/domains/events/management.ts`.

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Event
    DRAFT --> IN_REVIEW : Submit for Review\n(assertReadyForReview)
    DRAFT --> ARCHIVED : Archive

    IN_REVIEW --> DRAFT : Return to Draft
    IN_REVIEW --> APPROVED : Approve\n(Admin / Reviewer)

    APPROVED --> DRAFT : Reopen Draft
    APPROVED --> PUBLISHED : Publish\n(Verified Org + No Active Bans + assertReadyForPublish)

    PUBLISHED --> LIVE : Start Live Event\n(Verified Org)
    PUBLISHED --> POSTPONED : Postpone (reason required)\n[Enqueues attendee notifications]
    PUBLISHED --> CANCELLED : Cancel (reason required)\n[Enqueues attendee notifications]
    PUBLISHED --> ARCHIVED : Archive

    LIVE --> COMPLETED : Complete Event
    LIVE --> POSTPONED : Postpone (reason required)
    LIVE --> CANCELLED : Cancel (reason required)

    POSTPONED --> PUBLISHED : Reschedule & Republish
    POSTPONED --> CANCELLED : Cancel (reason required)
    POSTPONED --> ARCHIVED : Archive

    COMPLETED --> ARCHIVED : Archive
    CANCELLED --> ARCHIVED : Archive
    ARCHIVED --> [*]
```

### Discovery Eligibility Rules (`src/domains/discovery/`)
- **Public Listing (`/discover`, `/`)**: Requires `status IN [PUBLISHED, LIVE]`, `visibility IN [PUBLIC, UNLISTED]`, `ticketSalesPaused = false`, and no active `GLOBAL_ORGANIZATION` moderation ban.
- **Event Detail (`/discover/[eventId]`)**: Allows `status IN [PUBLISHED, LIVE, COMPLETED, POSTPONED, CANCELLED]` and `visibility IN [PUBLIC, UNLISTED]`. `PRIVATE` events are never exposed publicly.
- **SEO Indexing (`robots` & `sitemap.ts`)**: Only `PUBLIC` events in `[PUBLISHED, LIVE]` (not `UNLISTED`, `PRIVATE`, `DRAFT`, or `CANCELLED`) are included in `sitemap.xml` and marked indexable.

---

## 2. Ticket Reservation, Payment & Ticket Issuance Sequence

Implemented in `src/domains/ticketing/reservations.ts`, `payments.ts`, and `payment-transitions.ts`.

```mermaid
sequenceDiagram
    actor Attendee
    participant API as Ticketing API
    participant DB as PostgreSQL (Transaction + FOR UPDATE)
    participant Provider as Payment Provider (Chapa / Telebirr / CBE Birr / SantimPay)
    participant Queue as NotificationDelivery Queue

    Attendee->>API: POST /api/events/[eventId]/reservations
    API->>DB: BEGIN TX + Expire stale PENDING holds
    API->>DB: SELECT Event & TicketClasses FOR UPDATE
    DB-->>API: Check capacity: sold + activeHolds <= capacity
    API->>DB: INSERT Reservation (PENDING) + ReservationItems
    DB-->>API: COMMIT -> Reservation ID

    Attendee->>API: POST /api/events/[eventId]/checkout
    API->>DB: Validate Reservation, Bans, Totals -> INSERT Order (PENDING)
    DB-->>API: Order ID

    Attendee->>API: POST /api/events/[eventId]/orders/[orderId]/payments/initialize
    API->>DB: SELECT Order FOR UPDATE + Check PaymentAttempt_one_active_per_order_idx
    alt Free Order (totalAmount == 0)
        API->>DB: INSERT PaymentAttempt (FREE, CAPTURED) & issue tickets
    else Paid Order
        API->>DB: INSERT PaymentAttempt (INITIATED)
        API->>Provider: adapter.initialize(txRef, amount, currency)
        Provider-->>API: checkoutUrl + providerReference
        API->>DB: UPDATE PaymentAttempt (checkoutUrl, providerReference)
        API-->>Attendee: Redirect to Provider Checkout
    end

    Provider->>API: POST /api/payments/[provider]/webhook (HMAC-signed)
    API->>Provider: adapter.verifyTransaction(txRef)
    Provider-->>API: Verified status, amount, currency
    API->>DB: BEGIN TX -> SELECT Order, Event, TicketClass FOR UPDATE
    API->>DB: INSERT Tickets (VALID) + Sign emsqr1 QR tokens
    API->>DB: UPDATE Order=COMPLETED, Reservation=CONFIRMED, Attempt=CAPTURED
    API->>Queue: Enqueue ORDER_CONFIRMATION notification
    DB-->>API: COMMIT
```

---

## 3. Payment Webhook & Refund Processing Workflow

Implemented in `src/domains/ticketing/payments.ts` and `src/domains/payments/refunds.ts`.

```mermaid
flowchart TD
    Webhook["Inbound Provider Webhook\n/api/payments/[provider]/webhook"] --> Replay["assertWebhookReplayProtection()\n(Timestamp Skew + Redis NX Lock)"]
    Replay --> Sig["Verify Provider HMAC-SHA256 Signature"]
    Sig --> Lookup["Lookup PaymentAttempt by txRef"]
    Lookup --> Idem{"Order COMPLETED or\nAttempt Terminal?"}
    Idem -->|"Yes"| Return200["Return 200 Idempotent"]
    Idem -->|"No"| VerifyTx["Call adapter.verifyTransaction(txRef)\nVerify Amount & Currency"]
    VerifyTx -->|"Success"| Capture["markOrderCaptured() under FOR UPDATE"]
    VerifyTx -->|"Failed"| Fail["markPaymentFailed()\n(Never downgrades COMPLETED orders)"]

    RefundReq["Organizer / Admin Refund Request"] --> Policy["computeRefundPolicyDecision()\n(Cancelled/Postponed or >=72h: 100%,\n>=24h: 50%, <24h: 0%)"]
    Policy --> LockOrder["Lock Order FOR UPDATE\nCheck remaining refundable balance\nCheck adapter.supportsRefunds (CHAPA only)"]
    LockOrder --> InsertRefund["INSERT Refund (REQUESTED)"]
    InsertRefund --> CallChapa["Call Chapa /refund/{txRef} outside DB lock"]
    CallChapa -->|"Completed"| CompleteRefund["Update Refund=COMPLETED\nIf full refund: mark PaymentAttempt=REFUNDED\n& Tickets=REFUNDED + Enqueue Notification"]
    CallChapa -->|"Pending"| Processing["Update Refund=PROCESSING\n(Worker reconcilePendingRefunds polls Chapa)"]
    CallChapa -->|"Error"| FailedRefund["Update Refund=FAILED"]
```

---

## 4. QR Check-In & Offline Synchronization Sequence

Implemented in `src/domains/checkin/qr-payload.ts`, `qr-signing.ts`, `service.ts`, and `sync.ts`.

```mermaid
sequenceDiagram
    actor Staff as Gate Staff
    participant Console as Check-In Console (Online / Offline)
    participant API as /api/events/[eventId]/checkin(/sync)
    participant QR as qr-payload.ts (HMAC-SHA256)
    participant DB as PostgreSQL (Ticket FOR UPDATE NOWAIT)
    participant WS as Redis -> WebSocket Hub

    Note over Staff,Console: QR Format: emsqr1.<base64url(JSON)>.<base64url(HMAC)>

    alt Online Gate Scan
        Staff->>Console: Scan QR / Manual Ticket Lookup
        Console->>API: POST /checkin (clientScanId, gateId, qrToken)
    else Offline Batch Sync (up to 500 scans)
        Staff->>Console: Scans queued locally in browser
        Console->>API: POST /checkin/sync (scans[])
        API->>API: sortOfflineCheckInScansForSync (scannedAt, clientScanId)
    end

    API->>API: Check checkin.scan permission & GateStaffAssignment
    API->>DB: Check deduplication (eventId, clientScanId)
    API->>QR: Verify HMAC-SHA256 signature (timingSafeEqual)
    API->>DB: SELECT 1 FROM Ticket WHERE id=... FOR UPDATE NOWAIT
    alt Lock contention (55P03) or Ticket already USED
        API->>DB: INSERT CheckInEvent (DUPLICATE)
        API-->>Console: DUPLICATE
    else Ticket invalid / wrong gate tier
        API->>DB: INSERT CheckInEvent (REJECTED)
        API-->>Console: REJECTED
    else Valid Ticket
        API->>DB: UPDATE Ticket SET status=USED
        API->>DB: INSERT CheckInEvent (ACCEPTED) + AuditEvent
        API->>WS: publishWsChannelEvent(event:{id}:checkin & gate:{id})
        API-->>Console: ACCEPTED
    end
```

---

## 5. Role-Based Workflows Summary

- **Attendee (`/attendee/*`)**: Browse public catalog (`/discover`), reserve ticket holds, complete checkout (Chapa, Telebirr, CBE Birr, SantimPay, or free), view digital QR passes (`/attendee/tickets/[ticketId]`), transfer tickets (`TicketTransfer`), join waitlists (`WaitlistEntry`), submit event feedback (`Feedback`), and manage privacy/notification preferences.
- **Organizer (`/organizer/*`)**: Create organization & submit KYC, author events with sessions, gates, interactive venue layouts (`venueLayout`), and multi-tier `TicketClass` pricing/windows, assign gate staff (`GateStaffAssignment`), monitor live sales/check-in analytics, issue refunds, configure outbound webhook endpoints (`WebhookEndpoint`), and view settlements/payouts.
- **Gate Staff (`/staff/*`)**: Access event-scoped check-in console (`/staff/events/[eventId]`), scan QR passes online or queue offline scans (`syncOfflineCheckIns`), perform manual check-ins with override permissions, log gate incidents, and receive live WebSocket check-in metrics.
- **Platform Admin (`/admin/*`)**: Review and approve events (`IN_REVIEW` -> `APPROVED`), verify organization KYC, review abuse reports and risk cases, issue/lift `ModerationBan`s and adjudicate `ModerationAppeal`s, inspect system health/alerts (`/api/ops/alerts`, `/api/ops/metrics`), and audit platform finance/webhooks.
