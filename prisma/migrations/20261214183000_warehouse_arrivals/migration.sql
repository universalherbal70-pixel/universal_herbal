BEGIN;
ALTER TABLE "quality_records" DROP CONSTRAINT IF EXISTS "quality_records_purchaseItemId_key";
CREATE TABLE "warehouse_arrivals" (
  "id" TEXT PRIMARY KEY,
  "itemId" TEXT NOT NULL REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "receiptId" TEXT, "warehouse" TEXT NOT NULL, "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "receivedOn" TEXT NOT NULL,
  "lotId" TEXT REFERENCES "batch_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "inspectionId" TEXT UNIQUE REFERENCES "quality_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "releasedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "warehouse_arrivals_itemId_idx" ON "warehouse_arrivals"("itemId");
-- Legacy quantities are cumulative, so carry forward one balance per line without changing available stock.
INSERT INTO "warehouse_arrivals" ("id","itemId","receiptId","warehouse","quantity","receivedOn","inspectionId","lotId","createdAt")
SELECT 'legacy-' || i.id, i.id, r.id, COALESCE(p.warehouse,'Unassigned'), i."receivedQuantity",
  COALESCE(r."receivedOn",''), q.id, b.id, COALESCE(r."createdAt",CURRENT_TIMESTAMP)
FROM purchase_order_items i
LEFT JOIN products p ON p.id = i."productId"
LEFT JOIN quality_records q ON q."purchaseItemId" = i.id
LEFT JOIN batch_lots b ON b."productId"=i."productId" AND b."batchNumber"=q.batch
LEFT JOIN LATERAL (
  SELECT id, "receivedOn", "createdAt" FROM goods_receipts WHERE "orderId"=i."orderId" ORDER BY "createdAt" DESC LIMIT 1
) r ON TRUE
WHERE i."receivedQuantity" > 0;
COMMIT;
