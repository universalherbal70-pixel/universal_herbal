UPDATE "purchasing_records" AS child
SET "sourceId" = NULL
WHERE child."sourceId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "purchasing_records" AS source WHERE source."id" = child."sourceId");

CREATE INDEX "purchasing_records_sourceId_idx" ON "purchasing_records"("sourceId");
ALTER TABLE "purchasing_records" ADD CONSTRAINT "purchasing_records_sourceId_fkey"
FOREIGN KEY ("sourceId") REFERENCES "purchasing_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
