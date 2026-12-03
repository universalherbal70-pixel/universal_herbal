select
    json_value(payload, '$.id') as payment_id,
    json_value(payload, '$.order_id') as order_id,
    cast(json_value(payload, '$.amount') as int64) as payment_amount,
    lower(trim(json_value(payload, '$.method'))) as payment_method,
    lower(trim(json_value(payload, '$.status'))) as payment_status,
    timestamp(json_value(payload, '$.due_at')) as due_at,
    timestamp(json_value(payload, '$.paid_at')) as paid_at
from {{ source('crm', 'crm_sales_snapshot') }}
where entity = 'payments'
