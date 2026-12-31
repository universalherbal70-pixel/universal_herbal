-- Preserve the preset keys used by existing saved company and contact tabs.
INSERT INTO "workspace_options" ("group", "value", "label", "position") VALUES
  ('directoryDate', 'Today', 'Today', 0),
  ('directoryDate', 'Yesterday', 'Yesterday', 1),
  ('directoryDate', 'Tomorrow', 'Tomorrow', 2),
  ('directoryDate', 'This week', 'This week', 3),
  ('directoryDate', 'Last week', 'Last week', 4),
  ('directoryDate', 'Last 7 days', 'Last 7 days', 5),
  ('directoryDate', 'Last 30 days', 'Last 30 days', 6),
  ('directoryDate', 'This month', 'This month', 7),
  ('directoryDate', 'Last month', 'Last month', 8),
  ('directoryDate', 'This year', 'This year', 9),
  ('directoryDate', 'Last year', 'Last year', 10),
  ('directoryDate', '__range', 'Custom date range', 11)
ON CONFLICT ("group", "value") DO NOTHING;
