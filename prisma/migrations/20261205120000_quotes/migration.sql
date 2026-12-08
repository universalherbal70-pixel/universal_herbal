CREATE TABLE "quotes" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "customer" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "issuedOn" TEXT NOT NULL,
    "validUntil" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "showBrand" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft' CHECK ("status" IN ('Draft', 'Sent', 'Signed', 'Rejected')),
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "sampleOwner" TEXT,
    "opens" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "signedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "quotes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "quotes_ownerId_number_key" ON "quotes"("ownerId", "number");
CREATE INDEX "quotes_ownerId_createdAt_idx" ON "quotes"("ownerId", "createdAt");
