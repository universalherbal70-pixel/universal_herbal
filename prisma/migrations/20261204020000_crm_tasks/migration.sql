CREATE TABLE "crm_tasks" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "assigneeId" TEXT,
  "priority" TEXT NOT NULL DEFAULT 'medium',
  "status" TEXT NOT NULL DEFAULT 'todo',
  "dueDate" TEXT,
  "dueAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "leadId" TEXT,
  "leadKind" TEXT,
  "contactId" TEXT,
  "companyId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "crm_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "crm_tasks_priority_check" CHECK ("priority" IN ('low', 'medium', 'high')),
  CONSTRAINT "crm_tasks_status_check" CHECK ("status" IN ('todo', 'in-progress', 'done') AND (("status" = 'done') = ("completedAt" IS NOT NULL))),
  CONSTRAINT "crm_tasks_due_check" CHECK (num_nonnulls("dueDate", "dueAt") <= 1),
  CONSTRAINT "crm_tasks_link_check" CHECK (num_nonnulls("leadId", "contactId", "companyId") <= 1 AND ("leadId" IS NULL OR ("leadKind" IS NOT NULL AND "leadKind" IN ('lead', 'deal')))),
  CONSTRAINT "crm_tasks_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "crm_tasks_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "crm_tasks_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "crm_tasks_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "business_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "crm_tasks_assigneeId_status_idx" ON "crm_tasks"("assigneeId", "status");
CREATE INDEX "crm_tasks_leadId_idx" ON "crm_tasks"("leadId");
CREATE INDEX "crm_tasks_contactId_idx" ON "crm_tasks"("contactId");
CREATE INDEX "crm_tasks_companyId_idx" ON "crm_tasks"("companyId");
