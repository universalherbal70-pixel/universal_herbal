CREATE TABLE "purchase_shipments" (
  "orderId" TEXT PRIMARY KEY REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "grn" TEXT NOT NULL UNIQUE, "arrangement" TEXT, "carrier" TEXT, "lr" TEXT, "vehicle" TEXT,
  "document" BYTEA, "mime" TEXT, "dispatchedAt" TIMESTAMP(3), "transitAt" TIMESTAMP(3), "tracking" TEXT
);
ALTER TABLE "quality_records" ADD COLUMN "purchaseItemId" TEXT UNIQUE REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
INSERT INTO "purchase_shipments" ("orderId","grn")
SELECT "id", 'GRN-' || "number" FROM "purchase_orders" WHERE "approvedAt" IS NOT NULL;
