CREATE TABLE "mail_signatures" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "linkLabel" TEXT,
  "linkUrl" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mail_signatures_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mail_signatures_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "mail_signatures_ownerId_idx" ON "mail_signatures"("ownerId");
CREATE UNIQUE INDEX "mail_signatures_default_owner_key" ON "mail_signatures"("ownerId") WHERE "isDefault";

ALTER TABLE "mail_campaigns"
  ADD COLUMN "signatureId" TEXT,
  ADD COLUMN "signatureText" TEXT;
