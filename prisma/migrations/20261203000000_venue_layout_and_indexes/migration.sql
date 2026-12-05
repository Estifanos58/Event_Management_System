-- Add Event.venueLayout for interactive 2D/3D venue floorplans
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "venueLayout" JSONB;

-- Composite analytics & reconciliation performance indexes
CREATE INDEX IF NOT EXISTS "Order_orgId_status_currency_idx"
ON "Order"("orgId", "status", "currency");

CREATE INDEX IF NOT EXISTS "Order_eventId_status_currency_completedAt_idx"
ON "Order"("eventId", "status", "currency", "completedAt");

CREATE INDEX IF NOT EXISTS "CheckInEvent_eventId_status_scannedAt_idx"
ON "CheckInEvent"("eventId", "status", "scannedAt");
