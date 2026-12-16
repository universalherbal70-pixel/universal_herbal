BEGIN;
ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('Draft','Pending','Approved','Scheduled','Active','Completed','Archived'));
-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "endAt" TIMESTAMP(3),
ADD COLUMN     "plan" JSONB,
ADD COLUMN     "startAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "marketing_links" (
    "campaignId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_links_pkey" PRIMARY KEY ("kind","recordId")
);

-- CreateTable
CREATE TABLE "marketing_events" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketing_consent" (
    "channel" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_consent_pkey" PRIMARY KEY ("channel","address")
);

-- CreateTable
CREATE TABLE "marketing_deliveries" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Queued',
    "providerId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "marketing_links_campaignId_idx" ON "marketing_links"("campaignId");

-- CreateIndex
CREATE INDEX "marketing_events_campaignId_createdAt_idx" ON "marketing_events"("campaignId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_deliveries_token_key" ON "marketing_deliveries"("token");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_deliveries_providerId_key" ON "marketing_deliveries"("providerId");

-- CreateIndex
CREATE INDEX "marketing_deliveries_status_updatedAt_idx" ON "marketing_deliveries"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_deliveries_campaignId_channel_address_key" ON "marketing_deliveries"("campaignId", "channel", "address");

-- CreateIndex
CREATE INDEX "campaigns_status_startAt_idx" ON "campaigns"("status", "startAt");

-- AddForeignKey
ALTER TABLE "marketing_links" ADD CONSTRAINT "marketing_links_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_events" ADD CONSTRAINT "marketing_events_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_deliveries" ADD CONSTRAINT "marketing_deliveries_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


COMMIT;
