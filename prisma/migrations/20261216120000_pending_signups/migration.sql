ALTER TABLE "users"
  DROP CONSTRAINT "users_role_check",
  ADD CONSTRAINT "users_role_check" CHECK ("role" IN (
    'pending', 'admin', 'sales', 'accountant', 'qc_executive', 'supplier',
    'transporter', 'finance', 'sales_finance'
  ));
