select
    json_value(payload, '$.id') as product_id,
    trim(json_value(payload, '$.sku')) as sku,
    trim(json_value(payload, '$.name')) as product_name,
    lower(trim(json_value(payload, '$.category'))) as category,
    lower(trim(json_value(payload, '$.status'))) as product_status
from {{ source('crm', 'crm_sales_snapshot') }}
where entity = 'products'
