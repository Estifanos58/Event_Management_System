-- Additive composite indexes to support low-cost scheduled maintenance,
-- payment/refund reconciliation, and operational metrics queries without full-table scans.

CREATE INDEX IF NOT EXISTS "Event_status_startAt_idx"
  ON "Event"("status", "startAt");

CREATE INDEX IF NOT EXISTS "Reservation_status_expiresAt_idx"
  ON "Reservation"("status", "expiresAt");

CREATE INDEX IF NOT EXISTS "Reservation_status_updatedAt_idx"
  ON "Reservation"("status", "updatedAt");

CREATE INDEX IF NOT EXISTS "Reservation_createdAt_idx"
  ON "Reservation"("createdAt");

CREATE INDEX IF NOT EXISTS "WaitlistEntry_status_claimExpiresAt_idx"
  ON "WaitlistEntry"("status", "claimExpiresAt");

CREATE INDEX IF NOT EXISTS "Order_status_completedAt_idx"
  ON "Order"("status", "completedAt");

CREATE INDEX IF NOT EXISTS "PaymentAttempt_status_createdAt_idx"
  ON "PaymentAttempt"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "PaymentAttempt_status_updatedAt_idx"
  ON "PaymentAttempt"("status", "updatedAt");

CREATE INDEX IF NOT EXISTS "Refund_status_createdAt_idx"
  ON "Refund"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "TicketTransfer_status_expiresAt_idx"
  ON "TicketTransfer"("status", "expiresAt");

CREATE INDEX IF NOT EXISTS "CheckInEvent_scannedAt_status_idx"
  ON "CheckInEvent"("scannedAt", "status");

CREATE INDEX IF NOT EXISTS "DataExportJob_status_expiresAt_idx"
  ON "DataExportJob"("status", "expiresAt");

CREATE INDEX IF NOT EXISTS "WebhookOutboxEvent_status_createdAt_idx"
  ON "WebhookOutboxEvent"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "WebhookDeliveryAttempt_status_createdAt_idx"
  ON "WebhookDeliveryAttempt"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "InboundProviderEvent_status_createdAt_idx"
  ON "InboundProviderEvent"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_createdAt_idx"
  ON "NotificationDelivery"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_updatedAt_idx"
  ON "NotificationDelivery"("status", "updatedAt");
