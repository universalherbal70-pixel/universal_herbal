ALTER TABLE "support_cases" ADD COLUMN "orderId" TEXT REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "support_cases_orderId_idx" ON "support_cases"("orderId");
