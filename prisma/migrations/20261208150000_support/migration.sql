CREATE TABLE "support_cases" (
  "id" TEXT PRIMARY KEY,
  "number" SERIAL NOT NULL UNIQUE,
  "subject" TEXT NOT NULL,
  "customer" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "priority" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "assigneeId" TEXT,
  "assigneeName" TEXT,
  "responseDueAt" TIMESTAMP(3) NOT NULL,
  "firstResponseAt" TIMESTAMP(3),
  "satisfaction" INTEGER CHECK ("satisfaction" BETWEEN 1 AND 5),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "support_cases_createdAt_idx" ON "support_cases"("createdAt");

CREATE TABLE "support_messages" (
  "id" TEXT PRIMARY KEY,
  "caseId" TEXT NOT NULL REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "author" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "customer" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "support_messages_caseId_createdAt_idx" ON "support_messages"("caseId", "createdAt");

CREATE TABLE "support_solutions" (
  "id" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
