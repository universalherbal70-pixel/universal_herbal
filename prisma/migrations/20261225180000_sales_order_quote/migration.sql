ALTER TABLE "orders" ADD COLUMN "quoteId" TEXT REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "orders_quoteId_key" ON "orders"("quoteId");
