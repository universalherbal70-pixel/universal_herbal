BEGIN;
ALTER TABLE "quotes" ADD COLUMN "dealId" TEXT REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "quotes_dealId_idx" ON "quotes"("dealId");
COMMIT;
