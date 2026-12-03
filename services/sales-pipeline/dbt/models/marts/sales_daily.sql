select
    order_date,
    channel,
    count(*) as order_count,
    countif(order_status = 'cancelled') as cancelled_orders,
    sum(booked_amount) as booked_amount,
    sum(collected_amount) as collected_amount_for_orders,
    sum(refunded_amount) as refunded_amount_for_orders
from {{ ref('fct_sales_orders') }}
group by order_date, channel
