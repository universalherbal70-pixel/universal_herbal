select
    json_value(payload, '$.id') as order_item_id,
    json_value(payload, '$.order_id') as order_id,
    json_value(payload, '$.product_id') as product_id,
    trim(json_value(payload, '$.sku')) as sku,
    cast(json_value(payload, '$.quantity') as int64) as quantity,
    cast(json_value(payload, '$.unit_price') as int64) as unit_price
from {{ source('crm', 'crm_sales_snapshot') }}
where entity = 'order_items'
