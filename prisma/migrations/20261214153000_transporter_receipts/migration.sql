CREATE TABLE "transporter_receipts" (
  "id" TEXT PRIMARY KEY,
  "submittedAt" TIMESTAMP(3) NOT NULL,
  "answers" JSONB NOT NULL,
  "review" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3)
);
CREATE INDEX "transporter_receipts_submittedAt_idx" ON "transporter_receipts"("submittedAt");
