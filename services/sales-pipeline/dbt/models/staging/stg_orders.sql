select
    json_value(payload, '$.id') as order_id,
    json_value(payload, '$.number') as order_number,
    json_value(payload, '$.customer_id') as customer_id,
    lower(trim(json_value(payload, '$.status'))) as order_status,
    lower(trim(json_value(payload, '$.channel'))) as channel,
    cast(json_value(payload, '$.subtotal') as int64) as subtotal,
    cast(json_value(payload, '$.tax') as int64) as tax,
    cast(json_value(payload, '$.shipping') as int64) as shipping,
    cast(json_value(payload, '$.discount') as int64) as discount,
    cast(json_value(payload, '$.total') as int64) as order_total,
    timestamp(json_value(payload, '$.created_at')) as created_at
from {{ source('crm', 'crm_sales_snapshot') }}
where entity = 'orders'
