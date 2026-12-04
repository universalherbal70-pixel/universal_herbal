ALTER TABLE "activities"
  ADD COLUMN "meetingStartsAt" TIMESTAMP(3),
  ADD COLUMN "meetingDetails" JSONB;

CREATE INDEX "activities_meetingStartsAt_idx" ON "activities"("meetingStartsAt");
