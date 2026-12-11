CREATE TABLE "batch_lots" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "batchNumber" TEXT NOT NULL,
  "expiresOn" TEXT,
  "retestOn" TEXT,
  "notes" TEXT,
  "archivedAt" TIMESTAMP(3),
  CONSTRAINT "batch_lots_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "batch_lots_productId_batchNumber_key" ON "batch_lots"("productId", "batchNumber");
