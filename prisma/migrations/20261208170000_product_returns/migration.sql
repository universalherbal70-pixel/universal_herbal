CREATE TABLE "product_returns" (
  "id" TEXT PRIMARY KEY,
  "number" SERIAL NOT NULL UNIQUE,
  "requestId" TEXT NOT NULL UNIQUE,
  "kind" TEXT NOT NULL,
  "returnedOn" TEXT NOT NULL,
  "party" TEXT NOT NULL,
  "warehouse" TEXT NOT NULL,
  "originalDocument" TEXT NOT NULL,
  "linkedDocumentId" TEXT,
  "linkedDocumentLabel" TEXT,
  "reference" TEXT,
  "notes" TEXT,
  "stockStatus" TEXT NOT NULL,
  "creditStatus" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "product_returns_kind_returnedOn_idx" ON "product_returns"("kind", "returnedOn");

CREATE TABLE "product_return_lines" (
  "id" TEXT PRIMARY KEY,
  "returnId" TEXT NOT NULL REFERENCES "product_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "batch" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  UNIQUE ("returnId", "position")
);

CREATE TABLE "product_return_attachments" (
  "id" TEXT PRIMARY KEY,
  "returnId" TEXT NOT NULL REFERENCES "product_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" > 0),
  "content" BYTEA NOT NULL
);
CREATE INDEX "product_return_attachments_returnId_idx" ON "product_return_attachments"("returnId");
