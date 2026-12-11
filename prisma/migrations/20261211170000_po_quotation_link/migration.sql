ALTER TABLE "purchase_orders"
  ADD COLUMN "sourceQuotationId" TEXT,
  ADD COLUMN "quotedAmountCents" INTEGER;
CREATE UNIQUE INDEX "purchase_orders_sourceQuotationId_key" ON "purchase_orders"("sourceQuotationId");
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_sourceQuotationId_fkey"
FOREIGN KEY ("sourceQuotationId") REFERENCES "purchasing_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
