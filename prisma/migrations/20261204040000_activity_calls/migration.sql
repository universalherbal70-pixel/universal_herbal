ALTER TABLE "activities"
  ADD COLUMN "callAt" TIMESTAMP(3),
  ADD COLUMN "callDetails" JSONB;

CREATE INDEX "activities_callAt_idx" ON "activities"("callAt");
