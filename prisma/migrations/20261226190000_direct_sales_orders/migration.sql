ALTER TABLE "orders" ADD COLUMN "name" TEXT, ADD COLUMN "companyId" TEXT;
CREATE INDEX "orders_companyId_idx" ON "orders"("companyId");
ALTER TABLE "orders" ADD CONSTRAINT "orders_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "business_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
