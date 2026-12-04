ALTER TABLE "mail_campaigns" ADD COLUMN "trackEngagement" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "mail_deliveries"
  ADD COLUMN "trackingToken" TEXT,
  ADD COLUMN "trackingLinks" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "sentSubject" TEXT,
  ADD COLUMN "sentAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "mail_deliveries_trackingToken_key" ON "mail_deliveries"("trackingToken");
CREATE INDEX "mail_deliveries_address_sentAt_idx" ON "mail_deliveries"("address", "sentAt");

CREATE TABLE "mail_tracking_events" (
  "id" TEXT NOT NULL,
  "deliveryId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mail_tracking_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mail_tracking_events_kind_check" CHECK ("kind" IN ('open', 'click', 'reply')),
  CONSTRAINT "mail_tracking_events_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "mail_deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "mail_tracking_events_deliveryId_kind_eventKey_key" ON "mail_tracking_events"("deliveryId", "kind", "eventKey");
CREATE INDEX "mail_tracking_events_createdAt_idx" ON "mail_tracking_events"("createdAt");
