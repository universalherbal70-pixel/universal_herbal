CREATE TABLE "purchasing_records" (
  "id" TEXT PRIMARY KEY,
  "number" SERIAL NOT NULL UNIQUE,
  "kind" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "supplier" TEXT,
  "sourceId" TEXT,
  "sourceNumber" INTEGER,
  "reference" TEXT,
  "dueOn" TEXT,
  "amountCents" INTEGER CHECK ("amountCents" >= 0),
  "status" TEXT NOT NULL,
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "purchasing_records_kind_createdAt_idx" ON "purchasing_records"("kind", "createdAt");
