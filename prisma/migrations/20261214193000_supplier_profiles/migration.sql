BEGIN;
ALTER TABLE "vendors" ADD COLUMN "number" SERIAL NOT NULL UNIQUE;
CREATE TABLE "vendor_supplies" (
  "id" TEXT PRIMARY KEY,
  "vendorId" TEXT NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "product" TEXT NOT NULL, "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" >= 0), "unit" TEXT NOT NULL,
  UNIQUE ("vendorId","product","unit")
);
CREATE TABLE "vendor_documents" (
  "id" TEXT PRIMARY KEY,
  "vendorId" TEXT NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL, "name" TEXT NOT NULL, "mime" TEXT NOT NULL, "content" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "vendor_documents_vendorId_idx" ON "vendor_documents"("vendorId");
COMMIT;
