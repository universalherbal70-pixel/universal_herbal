BEGIN;

LOCK TABLE "leads", "crm_documents", "crm_tasks" IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE "deals" (LIKE "leads" INCLUDING DEFAULTS);
ALTER TABLE "deals"
  ALTER COLUMN "stage" SET DEFAULT 'qualified',
  ADD CONSTRAINT "deals_pkey" PRIMARY KEY ("id"),
  ADD CONSTRAINT "deals_ownerId_fkey" FOREIGN KEY ("ownerId")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "deals_stage_idx" ON "deals"("stage");
CREATE INDEX "deals_source_idx" ON "deals"("source");
CREATE INDEX "deals_ownerId_idx" ON "deals"("ownerId");

INSERT INTO "deals" SELECT lead.* FROM "leads" lead
WHERE lead."stage" IN ('qualified', 'proposal', 'negotiation', 'won', 'lost')
   OR jsonb_typeof(lead."details"->'deal') = 'object'
   OR EXISTS (SELECT 1 FROM "crm_documents" WHERE "dealId" = lead."id")
   OR EXISTS (SELECT 1 FROM "crm_tasks" WHERE "leadId" = lead."id" AND "leadKind" = 'deal');

UPDATE "deals" SET "stage" = 'qualified'
WHERE "stage" NOT IN ('qualified', 'proposal', 'negotiation', 'won', 'lost');

ALTER TABLE "crm_documents" DROP CONSTRAINT "crm_documents_dealId_fkey";
ALTER TABLE "crm_documents" ADD CONSTRAINT "crm_documents_dealId_fkey"
  FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "crm_tasks" DROP CONSTRAINT "crm_tasks_link_check", ADD COLUMN "dealId" TEXT;
UPDATE "crm_tasks" task SET "dealId" = task."leadId", "leadId" = NULL
FROM "deals" deal WHERE task."leadId" = deal."id";
ALTER TABLE "crm_tasks"
  DROP COLUMN "leadKind",
  ADD CONSTRAINT "crm_tasks_link_check" CHECK (num_nonnulls("leadId", "dealId", "contactId", "companyId") <= 1),
  ADD CONSTRAINT "crm_tasks_dealId_fkey" FOREIGN KEY ("dealId")
    REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "crm_tasks_dealId_idx" ON "crm_tasks"("dealId");

UPDATE "activities" activity SET "href" = '/deals/' || deal."id"
FROM "deals" deal WHERE activity."href" = '/leads/' || deal."id";

DELETE FROM "leads" lead USING "deals" deal WHERE lead."id" = deal."id";
COMMIT;
