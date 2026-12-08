CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL CHECK ("status" IN ('Active', 'Scheduled', 'Completed')),
    "reach" TEXT NOT NULL,
    "leads" INTEGER NOT NULL,
    "pipeline" INTEGER NOT NULL,
    "spend30d" INTEGER NOT NULL,
    "roas" INTEGER,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);
