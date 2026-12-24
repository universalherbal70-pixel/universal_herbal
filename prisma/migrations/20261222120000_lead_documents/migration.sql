BEGIN;
ALTER TABLE "crm_documents"
  ADD COLUMN "leadId" TEXT,
  ADD CONSTRAINT "crm_documents_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "crm_documents_lead_link_check" CHECK ("leadId" IS NULL OR
    (NOT "template" AND num_nonnulls("dealId", "companyId", "contactId") = 0));
CREATE INDEX "crm_documents_leadId_idx" ON "crm_documents"("leadId");
COMMIT;
