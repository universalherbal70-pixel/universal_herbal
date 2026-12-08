ALTER TABLE "quotes"
    ADD COLUMN "notes" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "acceptedAt" TIMESTAMP(3);

ALTER TABLE "quotes"
    DROP CONSTRAINT "quotes_status_check",
    ADD CONSTRAINT "quotes_status_check" CHECK ("status" IN ('Draft', 'Sent', 'Signed', 'Accepted', 'Rejected'));
