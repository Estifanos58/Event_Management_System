-- Add Event.category for first-class category filtering
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "category" TEXT;
CREATE INDEX IF NOT EXISTS "Event_category_idx" ON "Event"("category");

-- Add worker lease/claim tracking columns for distributed worker safety
ALTER TABLE "NotificationDelivery"
ADD COLUMN IF NOT EXISTS "lockedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "lockedBy" TEXT;

CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_lockedAt_nextAttemptAt_idx"
ON "NotificationDelivery"("status", "lockedAt", "nextAttemptAt");

ALTER TABLE "WebhookOutboxEvent"
ADD COLUMN IF NOT EXISTS "lockedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "lockedBy" TEXT;

CREATE INDEX IF NOT EXISTS "WebhookOutboxEvent_status_lockedAt_nextAttemptAt_idx"
ON "WebhookOutboxEvent"("status", "lockedAt", "nextAttemptAt");

-- Enforce at most one active payment attempt per order at the database level
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentAttempt_one_active_per_order_idx"
ON "PaymentAttempt"("orderId")
WHERE "status" IN ('INITIATED', 'PROCESSING', 'REQUIRES_ACTION', 'AUTHORIZED');
