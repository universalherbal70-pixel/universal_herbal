ALTER TABLE "warehouse_transfers" ADD COLUMN "voidedAt" TIMESTAMP(3);
CREATE TABLE "warehouse_directory_settings" (
  "scope" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "archived" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "warehouse_directory_settings_pkey" PRIMARY KEY ("scope", "name")
);
