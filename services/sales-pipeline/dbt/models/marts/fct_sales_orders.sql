select
    orders.*,
    date(orders.created_at, 'Asia/Kolkata') as order_date,
    customers.customer_type,
    payments.payment_status,
    payments.payment_method,
    payments.paid_at,
    payments.due_at,
    case when orders.order_status != 'cancelled' then orders.order_total else 0 end as booked_amount,
    case when payments.payment_status in ('paid', 'partial') then payments.payment_amount else 0 end as collected_amount,
    case when payments.payment_status = 'refunded' then payments.payment_amount else 0 end as refunded_amount
from {{ ref('stg_orders') }} as orders
left join {{ ref('stg_customers') }} as customers using (customer_id)
left join {{ ref('stg_payments') }} as payments using (order_id)
