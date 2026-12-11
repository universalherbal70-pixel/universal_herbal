ALTER TABLE "vendors"
  ADD COLUMN "gstin" TEXT,
  ADD COLUMN "paymentTerms" TEXT,
  ADD COLUMN "leadTimeDays" INTEGER,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notes" TEXT;
