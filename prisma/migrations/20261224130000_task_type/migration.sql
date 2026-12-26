ALTER TABLE "crm_tasks"
  ADD COLUMN "taskType" TEXT NOT NULL DEFAULT 'todo',
  ADD CONSTRAINT "crm_tasks_type_check" CHECK ("taskType" IN ('call', 'email', 'todo'));
