CREATE TABLE "automation_workflows" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "source" TEXT NOT NULL UNIQUE,
  "assigneeId" TEXT NOT NULL,
  "assigneeName" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "automation_runs" (
  "id" TEXT PRIMARY KEY,
  "workflowId" TEXT NOT NULL REFERENCES "automation_workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "workflowName" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "automation_runs_createdAt_idx" ON "automation_runs"("createdAt");
CREATE INDEX "automation_runs_actorId_createdAt_idx" ON "automation_runs"("actorId", "createdAt");
