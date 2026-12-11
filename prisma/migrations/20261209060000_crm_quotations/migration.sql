ALTER TABLE "quotes" ADD COLUMN "customerId" TEXT;

ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DELETE FROM "quotes" WHERE "isSample" = true;
