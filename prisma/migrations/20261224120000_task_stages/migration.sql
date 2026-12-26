ALTER TABLE "crm_tasks"
  DROP CONSTRAINT "crm_tasks_status_check",
  ADD CONSTRAINT "crm_tasks_status_check" CHECK (
    "status" IN ('todo', 'in-progress', 'waiting', 'done', 'deferred')
    AND (("status" = 'done') = ("completedAt" IS NOT NULL))
  );
