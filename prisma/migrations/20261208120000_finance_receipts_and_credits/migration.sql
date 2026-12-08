ALTER TABLE "purchase_order_items" ADD COLUMN "receivedQuantity" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_received_quantity_check"
    CHECK ("receivedQuantity" BETWEEN 0 AND "quantity");

ALTER TABLE "finance_documents"
    ADD COLUMN "creditedCents" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "gstCents" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "creditedGstCents" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "finance_credit_notes" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "gstCents" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "finance_credit_notes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "finance_credit_notes_documentId_fkey" FOREIGN KEY ("documentId")
      REFERENCES "finance_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "finance_credit_notes_number_key" ON "finance_credit_notes"("number");
CREATE INDEX "finance_credit_notes_documentId_idx" ON "finance_credit_notes"("documentId");
