CREATE TABLE "business_accounts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT,
    "parentId" TEXT,
    "site" TEXT,
    "number" TEXT,
    "type" TEXT,
    "industry" TEXT,
    "annualRevenue" DOUBLE PRECISION,
    "rating" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "fax" TEXT,
    "website" TEXT,
    "ticker" TEXT,
    "ownership" TEXT,
    "employees" INTEGER,
    "sicCode" TEXT,
    "billingAddress" JSONB,
    "shippingAddress" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "business_accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "business_accounts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "business_accounts_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "business_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "business_accounts_ownerId_idx" ON "business_accounts"("ownerId");
CREATE INDEX "business_accounts_parentId_idx" ON "business_accounts"("parentId");
