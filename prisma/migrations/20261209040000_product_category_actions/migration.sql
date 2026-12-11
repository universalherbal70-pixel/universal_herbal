CREATE TABLE "product_category_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false
);
