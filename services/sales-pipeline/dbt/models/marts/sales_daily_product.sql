select
    orders.order_date,
    items.product_id,
    items.sku,
    products.product_name,
    products.category,
    sum(items.quantity) as units_ordered,
    sum(items.quantity * items.unit_price) as gross_item_amount
from {{ ref('stg_order_items') }} as items
join {{ ref('fct_sales_orders') }} as orders using (order_id)
join {{ ref('stg_products') }} as products using (product_id)
where orders.order_status != 'cancelled'
group by orders.order_date, items.product_id, items.sku, products.product_name, products.category
