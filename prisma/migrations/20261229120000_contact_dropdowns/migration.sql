INSERT INTO "workspace_options" ("group", "value", "label", "position") VALUES
  ('contactCreatorFallback', 'unknown', 'Not recorded', 0),
  ('contactOptional', '', 'None', 0),
  ('contactDefaultType', 'retail', 'Individual Customer', 0)
ON CONFLICT ("group", "value") DO NOTHING;
