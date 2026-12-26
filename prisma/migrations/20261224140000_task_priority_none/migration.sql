ALTER TABLE "crm_tasks"
  DROP CONSTRAINT "crm_tasks_priority_check",
  ADD CONSTRAINT "crm_tasks_priority_check" CHECK ("priority" IN ('none', 'low', 'medium', 'high'));
