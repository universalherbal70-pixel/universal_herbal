"""Read-only CRM queries backed by the same PostgreSQL database as the API.

The chatbot never writes to the database and never accepts raw SQL from the
model: every tool maps to one of the fixed queries below.
"""

from __future__ import annotations

import json
import re
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import get_settings

_connection_pool: ConnectionPool | None = None

# Prisma keeps camelCase column names in PostgreSQL (e.g. "customerId"),
# so they must be quoted. snake_case aliases keep the Python payload simple.
ORDER_COLUMNS = """
    o.id, o.number, o.status, o."customerId" AS customer_id,
    o."paymentStatus" AS payment_status, o."paymentMethod" AS payment_method,
    o.subtotal, o.tax, o.shipping, o.discount, o.total,
    o.city, o.channel,
    o."expectedAt" AS expected_at, o."createdAt" AS created_at, o."updatedAt" AS updated_at,
    o.note,
    c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
"""


def _dsn(url: str) -> str:
    """Prisma's ?schema=public parameter is not a libpq setting."""
    parts = urlsplit(url)
    query = [(key, value) for key, value in parse_qsl(parts.query) if key != "schema"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), ""))


def _get_pool() -> ConnectionPool:
    global _connection_pool
    if _connection_pool is None:
        _connection_pool = ConnectionPool(
            _dsn(get_settings().database_url),
            min_size=1,
            max_size=5,
            open=True,
        )
    return _connection_pool


def close_pool() -> None:
    global _connection_pool
    if _connection_pool is not None:
        _connection_pool.close()
        _connection_pool = None


def fetch_all(query: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    with _get_pool().connection() as connection:
        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute("SET TRANSACTION READ ONLY")
            cursor.execute(query, params)
            return [dict(row) for row in cursor.fetchall()]


def fetch_one(query: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
    with _get_pool().connection() as connection:
        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute("SET TRANSACTION READ ONLY")
            cursor.execute(query, params)
            row = cursor.fetchone()
            return dict(row) if row else None


def as_json(value: Any) -> str:
    """Compact JSON for Gemini function responses (dates become ISO strings)."""
    return json.dumps(value, ensure_ascii=False, default=str)


def _digits(value: str) -> str:
    return re.sub(r"\D", "", value)


def find_orders(
    *,
    number: str | None = None,
    order_id: str | None = None,
    customer_id: str | None = None,
    product_sku: str | None = None,
    email: str | None = None,
    phone: str | None = None,
    customer_name: str | None = None,
    status: str | None = None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    """Find orders by identity, customer, the SKU on a line item, or status."""
    conditions: list[str] = []
    params: list[Any] = []

    if number:
        if re.fullmatch(r"UH-\d{4}-\d{3,}", number.strip(), re.IGNORECASE):
            conditions.append("o.number = %s")
            params.append(number.strip().upper())
        else:
            conditions.append("o.number ILIKE %s")
            params.append(f"%{number.strip()}%")
    if order_id:
        conditions.append("o.id = %s")
        params.append(order_id.strip())
    if customer_id:
        conditions.append('o."customerId" = %s')
        params.append(customer_id.strip())
    if product_sku:
        conditions.append('''EXISTS (
            SELECT 1 FROM order_items oi
            JOIN products p ON p.id = oi."productId"
            WHERE oi."orderId" = o.id AND (lower(oi.sku) = lower(%s) OR lower(p.sku) = lower(%s))
        )''')
        params.extend([product_sku.strip(), product_sku.strip()])
    if email:
        conditions.append("c.email ILIKE %s")
        params.append(f"%{email.strip()}%")
    if phone:
        conditions.append("regexp_replace(c.phone, '\\D', '', 'g') LIKE %s")
        params.append(f"%{_digits(phone)}%")
    if customer_name:
        conditions.append("c.name ILIKE %s")
        params.append(f"%{customer_name.strip()}%")
    if status:
        conditions.append("o.status ILIKE %s")
        params.append(f"%{status.strip()}%")

    where = " AND ".join(conditions) if conditions else "TRUE"
    params.append(max(1, min(int(limit), 20)))

    return fetch_all(
        f"""
        SELECT {ORDER_COLUMNS},
               (SELECT COUNT(*)::int FROM order_items oi WHERE oi."orderId" = o.id) AS item_count
        FROM orders o
        JOIN customers c ON c.id = o."customerId"
        WHERE {where}
        ORDER BY o."createdAt" DESC, o.id DESC
        LIMIT %s
        """,
        tuple(params),
    )


def get_order_details(number: str) -> dict[str, Any] | None:
    """Full order record with customer, line items and payment information."""
    columns = fetch_all(
        f'SELECT {ORDER_COLUMNS} FROM orders o JOIN customers c ON c.id = o."customerId" WHERE o.number = %s',
        (number,),
    )
    if not columns:
        return None

    order = dict(columns[0])
    order_id = order["id"]
    order["items"] = fetch_all(
        """
        SELECT name, sku, quantity, "unitPrice" AS unit_price
        FROM order_items WHERE "orderId" = %s ORDER BY name
        """,
        (order_id,),
    )
    payment = fetch_one(
        """
        SELECT amount, method, status, reference,
               "dueAt" AS due_at, "paidAt" AS paid_at
        FROM payments WHERE "orderId" = %s
        """,
        (order_id,),
    )
    order["payment"] = payment
    return order


def find_customer(
    *,
    email: str | None = None,
    phone: str | None = None,
    name: str | None = None,
) -> dict[str, Any] | None:
    """Customer profile plus their five most recent orders."""
    conditions: list[str] = []
    params: list[Any] = []
    if email:
        conditions.append("email ILIKE %s")
        params.append(f"%{email.strip()}%")
    if phone:
        conditions.append("regexp_replace(phone, '\\D', '', 'g') LIKE %s")
        params.append(f"%{_digits(phone)}%")
    if name:
        conditions.append("name ILIKE %s")
        params.append(f"%{name.strip()}%")

    if not conditions:
        return None
    where = " AND ".join(conditions)

    customer = fetch_one(
        f"""
        SELECT id, name, company, email, phone, city, state, type, status,
               "lifetimeValue" AS lifetime_value, "ordersCount" AS orders_count,
               "lastOrderAt" AS last_order_at, tags, notes
        FROM customers WHERE {where} ORDER BY "createdAt" DESC LIMIT 1
        """,
        tuple(params),
    )
    if not customer:
        return None

    customer.pop("id", None)
    customer["recent_orders"] = find_orders(
        email=customer.get("email"), limit=5
    )
    return customer


def order_summary() -> dict[str, Any]:
    """High-level counts and revenue grouped by order status."""
    by_status = fetch_all(
        """
        SELECT status, COUNT(*)::int AS count, COALESCE(SUM(total), 0)::int AS revenue
        FROM orders GROUP BY status ORDER BY status
        """
    )
    totals = fetch_one(
        """
        SELECT
          COUNT(*)::int AS total_orders,
          COALESCE(SUM(total), 0)::int AS total_revenue,
          (SELECT COUNT(*)::int FROM customers) AS total_customers,
          (SELECT COUNT(*)::int FROM payments WHERE status <> 'paid') AS unpaid_payments
        FROM orders
        """
    )
    return {"by_status": by_status, "totals": totals or {}}


def low_stock_products(limit: int = 10) -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT name, sku, category, stock, "reorderLevel" AS reorder_level, warehouse
        FROM products
        WHERE status = 'active' AND stock <= "reorderLevel"
        ORDER BY stock ASC LIMIT %s
        """,
        (max(1, min(int(limit), 20)),),
    )


def workspace_details() -> dict[str, Any] | None:
    return fetch_one(
        """
        SELECT name, "businessName" AS business_name, email, phone, gstin, address, currency
        FROM workspace_settings WHERE id = 'workspace'
        """
    )


def customer_locations(city: str = "", limit: int = 10) -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT city, state, count(*) AS customers
        FROM customers WHERE city ILIKE %s
        GROUP BY city, state ORDER BY customers DESC, city, state LIMIT %s
        """,
        (f"%{city.strip()}%", max(1, min(int(limit), 20))),
    )


def find_products(query: str = "", limit: int = 10) -> list[dict[str, Any]]:
    term = f"%{query.strip()}%"
    return fetch_all(
        """
        SELECT sku, name, category, price, stock, warehouse, status
        FROM products
        WHERE sku ILIKE %s OR name ILIKE %s OR category ILIKE %s
        ORDER BY (status = 'active') DESC, name, id LIMIT %s
        """,
        (term, term, term, max(1, min(int(limit), 20))),
    )


def lead_pipeline() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT stage, count(*) AS leads, sum(value) AS value
        FROM leads GROUP BY stage ORDER BY count(*) DESC, stage
        """
    )


def find_leads(query: str, limit: int = 10) -> list[dict[str, Any]]:
    term = f"%{query.strip()}%"
    return fetch_all(
        """
        SELECT name, company, city, stage, value, "expectedCloseAt" AS expected_close_at
        FROM leads WHERE name ILIKE %s OR company ILIKE %s OR city ILIKE %s
        ORDER BY "updatedAt" DESC, id LIMIT %s
        """,
        (term, term, term, max(1, min(int(limit), 20))),
    )


def payment_summary() -> dict[str, Any]:
    return fetch_one(
        """
        SELECT
          count(*) FILTER (WHERE p.status IN ('pending', 'partial', 'overdue')) AS open_payments,
          count(*) FILTER (
            WHERE p.status = 'overdue'
              OR (p.status IN ('pending', 'partial') AND p."dueAt" < timezone('UTC', now()))
          ) AS overdue_payments,
          coalesce(sum(CASE
            WHEN p.status = 'partial' THEN greatest(o.total - p.amount, 0)
            WHEN p.status IN ('pending', 'overdue') THEN p.amount ELSE 0 END), 0) AS outstanding,
          coalesce(sum(p.amount) FILTER (WHERE p.status IN ('paid', 'partial')), 0) AS collected
        FROM payments p JOIN orders o ON o.id = p."orderId"
        """
    ) or {}


def recent_inventory(limit: int = 8) -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT p.name, p.sku, m.type, m.quantity, m.warehouse, m."createdAt" AS created_at
        FROM inventory_movements m JOIN products p ON p.id = m."productId"
        ORDER BY m."createdAt" DESC, m.id DESC LIMIT %s
        """,
        (max(1, min(int(limit), 20)),),
    )


def recent_activity(limit: int = 8) -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT kind, title, "createdAt" AS created_at
        FROM activities ORDER BY "createdAt" DESC, id DESC LIMIT %s
        """,
        (max(1, min(int(limit), 20)),),
    )
