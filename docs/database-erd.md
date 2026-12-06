# Database & Entity Relationships

Dinkinesh uses **PostgreSQL** with **Prisma ORM** (`prisma/schema.prisma`, 39 models). Below is the complete entity-relationship model and key database-level integrity constraints.

---

## Complete PostgreSQL ER Diagram

```mermaid
erDiagram
    User ||--o{ Session : "has"
    User ||--o{ Account : "has"
    User ||--o{ RoleBinding : "holds"
    User ||--o{ Event : "creates"
    User ||--o{ Reservation : "places"
    User ||--o{ Order : "buys"
    User ||--o{ Ticket : "owns"
    User ||--o{ Ticket : "attends"
    User ||--o{ TicketTransfer : "sends"
    User ||--o{ TicketTransfer : "receives"
    User ||--o{ WaitlistEntry : "joins"
    User ||--o{ CheckInEvent : "scans"
    User ||--o{ Feedback : "submits"
    User ||--o{ AbuseReport : "reports"
    User ||--o{ RiskCase : "creates"
    User ||--o{ GateStaffAssignment : "assigned_to"
    User ||--o{ AuditEvent : "acts"
    User ||--o{ DataExportJob : "requests"
    User ||--o{ PolicyAcceptance : "accepts"
    User ||--o{ DataDeletionRequest : "requests"
    User ||--o{ WebhookEndpoint : "creates"
    User ||--o| NotificationPreference : "configures"
    User ||--o{ NotificationDelivery : "receives"
    User ||--o{ ModerationBan : "subject_or_actor"
    User ||--o{ ModerationAppeal : "submits_or_reviews"

    Organization ||--o{ RoleBinding : "scopes"
    Organization ||--o{ Event : "hosts"
    Organization ||--o{ Order : "settles"
    Organization ||--o{ Settlement : "earns"
    Organization ||--o{ Payout : "receives"
    Organization ||--o{ AbuseReport : "referenced_in"
    Organization ||--o{ RiskCase : "scoped_to"
    Organization ||--o{ ModerationBan : "subject_or_scope"
    Organization ||--o{ DataExportJob : "exports"
    Organization ||--o{ WebhookEndpoint : "owns"
    Organization ||--o{ WebhookOutboxEvent : "emits"
    Organization ||--o{ InboundProviderEvent : "receives"
    Organization ||--o{ NotificationDelivery : "sends"

    Event ||--o{ EventSession : "contains"
    Event ||--o{ Gate : "operates"
    Event ||--o{ GateStaffAssignment : "assigns"
    Event ||--o{ GateTicketClassAccess : "restricts"
    Event ||--o{ TicketClass : "offers"
    Event ||--o{ Reservation : "holds"
    Event ||--o{ WaitlistEntry : "queues"
    Event ||--o{ Order : "processes"
    Event ||--o{ Ticket : "issues"
    Event ||--o{ CheckInEvent : "logs"
    Event ||--o{ Feedback : "receives"
    Event ||--o{ Settlement : "generates"
    Event ||--o{ RoleBinding : "scopes"
    Event ||--o{ AbuseReport : "reported_in"
    Event ||--o{ RiskCase : "scoped_to"
    Event ||--o{ WebhookEndpoint : "configures"
    Event ||--o{ WebhookOutboxEvent : "emits"
    Event ||--o{ InboundProviderEvent : "receives"
    Event ||--o{ NotificationDelivery : "triggers"
    Event ||--o{ DataExportJob : "exports"

    Gate ||--o{ GateStaffAssignment : "staffed_by"
    Gate ||--o{ GateTicketClassAccess : "allows"
    Gate ||--o{ CheckInEvent : "records"

    TicketClass ||--o{ GateTicketClassAccess : "permitted_at"
    TicketClass ||--o{ ReservationItem : "reserved_in"
    TicketClass ||--o{ WaitlistEntry : "waitlisted_for"
    TicketClass ||--o{ Ticket : "classifies"

    Reservation ||--o{ ReservationItem : "contains"
    Reservation ||--o| Order : "converts_to"

    Order ||--o{ PaymentAttempt : "attempted_by"
    Order ||--o{ Refund : "refunded_via"
    Order ||--o{ Ticket : "fulfills"

    PaymentAttempt ||--o{ Refund : "backs"

    Ticket ||--o{ TicketTransfer : "transferred_via"
    Ticket ||--o{ CheckInEvent : "checked_in_at"

    AbuseReport ||--o{ ModerationBan : "triggers"
    RiskCase ||--o{ ModerationBan : "triggers"
    ModerationBan ||--o{ ModerationAppeal : "appealed_via"

    Payout ||--o{ Settlement : "disburses"

    WebhookEndpoint ||--o{ WebhookDeliveryAttempt : "receives"
    WebhookOutboxEvent ||--o{ WebhookDeliveryAttempt : "dispatched_as"

    NotificationDelivery ||--o{ NotificationDeliveryAttempt : "attempted_as"
```

---

## Key Integrity Constraints & Migrations

- **Single Active Payment Attempt per Order** (`20260413000000_improvements_category_worker_locks_payment_idx`):
  - Partial unique index `PaymentAttempt_one_active_per_order_idx` on `"PaymentAttempt" ("orderId")` where `"status" IN ('INITIATED', 'PROCESSING', 'REQUIRES_ACTION', 'AUTHORIZED')`.
  - Prevents concurrent payment initializations from creating duplicate active attempts for the same order.
- **Immutable Audit Trail**:
  - Database triggers `AuditEvent_no_update` and `AuditEvent_no_delete` prevent modification or deletion of `AuditEvent` records during normal operation.
- **Worker Lease Locking**:
  - `NotificationDelivery` and `WebhookOutboxEvent` include `lockedAt`, `lockedBy`, and composite indexes `("status", "lockedAt", "nextAttemptAt")` for atomic multi-replica job claiming.
- **Idempotency & Deduplication Keys**:
  - `Reservation.idempotencyKey` (unique)
  - `Order.reservationId` (unique 1:1)
  - `PaymentAttempt.idempotencyKey` (unique) & `@@unique([provider, providerEventId])`
  - `InboundProviderEvent` `@@unique([provider, providerEventId])`
  - `WebhookOutboxEvent.idempotencyKey` (unique)
  - `NotificationDelivery.idempotencyKey` (unique)
  - `CheckInEvent` `@@unique([eventId, clientScanId])` for offline scan deduplication
- **Discovery & Analytics Indexes** (`20260413000000_*`, `20261203000000_venue_layout_and_indexes`):
  - `Event(category)`, `Event(visibility, status)`, `Event(orgId, status)`, `Event(startAt, endAt)`
  - `Order(orgId, status, currency)`, `Order(eventId, status, currency, completedAt)`
  - `CheckInEvent(eventId, status, scannedAt)`
