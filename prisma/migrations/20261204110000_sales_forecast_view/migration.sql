CREATE VIEW public.sales_forecast_deals AS
SELECT
  deal."id" AS deal_id,
  deal."name" AS deal_name,
  deal."company",
  deal."ownerId" AS salesperson_id,
  owner."name" AS salesperson_name,
  deal."stage",
  deal."expectedCloseAt"::date AS expected_close_date,
  (deal."actualCloseAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS actual_close_date,
  CASE WHEN deal."stage" = 'won'
    THEN (deal."actualCloseAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date
    ELSE deal."expectedCloseAt"::date
  END AS forecast_date,
  deal."value" AS deal_value,
  CASE WHEN deal."stage" = 'won' THEN 100 ELSE deal."probability" END AS win_probability,
  CASE WHEN deal."stage" = 'won' THEN deal."value" ELSE 0 END AS closed_won_value,
  CASE WHEN deal."stage" <> 'won' THEN deal."value"::numeric * deal."probability" / 100 END AS weighted_open_value
FROM public.deals AS deal
LEFT JOIN public.users AS owner ON owner."id" = deal."ownerId"
WHERE deal."stage" <> 'lost'
  AND (deal."stage" <> 'won' OR deal."actualCloseAt" IS NOT NULL);
