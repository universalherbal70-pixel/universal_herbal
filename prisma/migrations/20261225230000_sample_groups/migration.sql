ALTER TABLE "sample_requests" ADD COLUMN "groupId" TEXT, ADD COLUMN "companyId" TEXT;
CREATE INDEX "sample_requests_groupId_idx" ON "sample_requests"("groupId");
CREATE INDEX "sample_requests_companyId_idx" ON "sample_requests"("companyId");
