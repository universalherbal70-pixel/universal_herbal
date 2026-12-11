CREATE TABLE "goods_receipts" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "transporter" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "receivedOn" TEXT NOT NULL,
    "vehicleNumber" TEXT,
    "notes" TEXT,
    "recordedBy" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "photo" BYTEA NOT NULL,
    "photoMime" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "goods_receipts_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "goods_receipts_orderId_createdAt_idx" ON "goods_receipts"("orderId", "createdAt");
