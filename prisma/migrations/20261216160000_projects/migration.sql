BEGIN;
-- CreateTable
CREATE TABLE "project_groups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "contactIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "project_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_projects" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "groupId" TEXT,
    "schedule" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "strict" BOOLEAN NOT NULL,
    "description" TEXT NOT NULL,
    "work" JSONB NOT NULL,
    "isPublic" BOOLEAN NOT NULL,
    "template" BOOLEAN NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crm_projects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_groups_company_name_key" ON "project_groups"("company", "name");

-- CreateIndex
CREATE UNIQUE INDEX "crm_projects_number_key" ON "crm_projects"("number");

-- AddForeignKey
ALTER TABLE "crm_projects" ADD CONSTRAINT "crm_projects_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "project_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;


COMMIT;
