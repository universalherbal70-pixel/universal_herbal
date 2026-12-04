CREATE TABLE "mail_campaigns" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "subjectB" TEXT,
  "body" TEXT NOT NULL,
  "personalize" BOOLEAN NOT NULL DEFAULT true,
  "recipientKeys" TEXT[] NOT NULL,
  "senderName" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "scheduledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mail_campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mail_campaigns_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "mail_campaigns_ownerId_updatedAt_idx" ON "mail_campaigns"("ownerId", "updatedAt");

CREATE TABLE "mail_deliveries" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "company" TEXT,
  "recordHref" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  CONSTRAINT "mail_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mail_deliveries_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "mail_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "mail_deliveries_campaignId_address_key" ON "mail_deliveries"("campaignId", "address");
