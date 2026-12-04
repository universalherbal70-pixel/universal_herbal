ALTER TABLE "leads"
  ADD COLUMN "actualCloseAt" TIMESTAMP(3),
  ALTER COLUMN "probability" DROP NOT NULL,
  ALTER COLUMN "probability" DROP DEFAULT;

-- Capture actual transitions, including CSV imports. Existing wins have no
-- recorded closing date and remain undated until a new transition to won.
CREATE FUNCTION record_lead_actual_close() RETURNS trigger AS $$
BEGIN
  IF NEW.stage <> 'won' THEN
    NEW."actualCloseAt" := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW."actualCloseAt" := timezone('UTC', CURRENT_TIMESTAMP);
  ELSIF OLD.stage <> 'won' THEN
    NEW."actualCloseAt" := timezone('UTC', CURRENT_TIMESTAMP);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lead_actual_close
BEFORE INSERT OR UPDATE OF stage ON "leads"
FOR EACH ROW EXECUTE FUNCTION record_lead_actual_close();

CREATE TABLE "sales_forecast_targets" (
  "period" TEXT NOT NULL,
  "periodStart" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  CONSTRAINT "sales_forecast_targets_pkey" PRIMARY KEY ("period", "periodStart", "ownerId")
);
