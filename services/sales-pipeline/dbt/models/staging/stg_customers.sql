select
    json_value(payload, '$.id') as customer_id,
    lower(trim(json_value(payload, '$.type'))) as customer_type,
    lower(trim(json_value(payload, '$.status'))) as customer_status
from {{ source('crm', 'crm_sales_snapshot') }}
where entity = 'customers'
