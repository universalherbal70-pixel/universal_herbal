ALTER TABLE "purchase_orders" ADD COLUMN "approvedAt" TIMESTAMP(3), ADD COLUMN "approvedBy" TEXT;

CREATE TABLE "finance_documents" (
  "id" TEXT PRIMARY KEY,
  "number" TEXT NOT NULL UNIQUE,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "salesOrderId" TEXT UNIQUE REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "purchaseOrderId" TEXT UNIQUE REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sourceNumber" TEXT NOT NULL,
  "party" TEXT NOT NULL,
  "reference" TEXT,
  "notes" TEXT,
  "dueOn" TEXT NOT NULL,
  "totalCents" INTEGER NOT NULL,
  "paidCents" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finalizedAt" TIMESTAMP(3),
  CHECK (("kind" = 'invoice' AND "salesOrderId" IS NOT NULL AND "purchaseOrderId" IS NULL)
      OR ("kind" = 'bill' AND "purchaseOrderId" IS NOT NULL AND "salesOrderId" IS NULL)),
  CHECK ("totalCents" > 0 AND "paidCents" BETWEEN 0 AND "totalCents"),
  CHECK ("status" IN ('draft', 'open'))
);
CREATE INDEX "finance_documents_kind_status_dueOn_idx" ON "finance_documents"("kind", "status", "dueOn");

CREATE TABLE "finance_payments" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "finance_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" > 0),
  "paidOn" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("documentId", "reference")
);
CREATE INDEX "finance_payments_paidOn_idx" ON "finance_payments"("paidOn");

CREATE TABLE "finance_audit" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "finance_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "action" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "detail" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "finance_audit_documentId_createdAt_idx" ON "finance_audit"("documentId", "createdAt");
