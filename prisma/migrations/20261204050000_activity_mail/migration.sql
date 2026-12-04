ALTER TABLE "activities"
  ADD COLUMN "emailDetails" JSONB,
  ADD COLUMN "emailFolder" TEXT,
  ADD COLUMN "emailStarred" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailRead" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailTrashed" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "activities_actorId_kind_createdAt_idx" ON "activities"("actorId", "kind", "createdAt");
