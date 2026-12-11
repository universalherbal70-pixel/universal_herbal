CREATE TABLE "quality_records" (
  "id" TEXT NOT NULL,
  "number" SERIAL NOT NULL,
  "kind" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "checkedOn" TEXT NOT NULL,
  "batch" TEXT,
  "reference" TEXT,
  "notes" TEXT,
  "correctiveAction" TEXT,
  "recordedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "quality_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "quality_records_number_key" ON "quality_records"("number");
CREATE INDEX "quality_records_kind_checkedOn_idx" ON "quality_records"("kind", "checkedOn");
