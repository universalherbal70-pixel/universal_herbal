CREATE TABLE "crm_documents" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "template" BOOLEAN NOT NULL DEFAULT false,
    "uploadedById" TEXT,
    "dealId" TEXT,
    "companyId" TEXT,
    "contactId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "crm_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "crm_documents_link_check" CHECK (num_nonnulls("dealId", "companyId", "contactId") <= 1 AND (NOT "template" OR num_nonnulls("dealId", "companyId", "contactId") = 0)),
    CONSTRAINT "crm_documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "crm_documents_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "crm_documents_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "business_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "crm_documents_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "crm_documents_template_updatedAt_idx" ON "crm_documents"("template", "updatedAt");
CREATE INDEX "crm_documents_dealId_idx" ON "crm_documents"("dealId");
CREATE INDEX "crm_documents_companyId_idx" ON "crm_documents"("companyId");
CREATE INDEX "crm_documents_contactId_idx" ON "crm_documents"("contactId");
