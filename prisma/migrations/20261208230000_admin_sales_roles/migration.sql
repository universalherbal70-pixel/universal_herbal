BEGIN;
UPDATE "users" SET "role" = 'sales' WHERE "role" NOT IN ('admin', 'sales');
ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('admin', 'sales'));
COMMIT;
