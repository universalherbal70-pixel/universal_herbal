CREATE VIEW public.companies AS
SELECT
  lower(btrim(customer.company)) AS id,
  min(btrim(customer.company)) AS name,
  jsonb_agg(
    jsonb_build_object('id', customer.id, 'name', customer.name)
    ORDER BY customer.name, customer.id
  ) AS contacts
FROM public.customers AS customer
WHERE btrim(customer.company) <> ''
GROUP BY lower(btrim(customer.company));
