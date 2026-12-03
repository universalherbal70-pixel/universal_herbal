"""Database-backed answers that work without a Google API key.

The same fixed queries are exposed to Gemini as tools (see tools.py), so this
rules engine is both a graceful fallback and an easy way to test the CRM
lookup flow locally.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any

from . import db

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"\+?\d[\d\s()\-]{7,}\d")
ORDER_TOKEN_RE = re.compile(r"\b([A-Za-z]{2,6}[-#/]?\d{2,}[A-Za-z0-9\-/]*)\b")
AFTER_ORDER_RE = re.compile(
    r"\border\s*(?:no\.?|number|id|#)?\s*[:\-=]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{2,})",
    re.IGNORECASE,
)
ORDER_NUMBER_RE = re.compile(r"\bUH-\d{4}-\d{3,}\b", re.IGNORECASE)
DISPLAY_ORDER_RE = re.compile(r"UH-\d+(?:-\d+)?", re.IGNORECASE)
ORDER_FILTER_RE = re.compile(
    r"\b(?P<label>order[\s_-]*id|customer[\s_-]*id|(?:product[\s_-]*)?sku)\b"
    r"\s*[:=#]?\s*[`'\"]?(?P<value>[a-z0-9][a-z0-9_-]*)",
    re.IGNORECASE,
)
ORDER_FILTER_KEYS = {"orderid": "order_id", "customerid": "customer_id", "productsku": "product_sku", "sku": "product_sku"}

NON_ORDER_WORDS = {
    "status", "where", "what", "when", "today", "please", "pending",
    "delivery", "track", "update", "number", "order", "paid", "your",
}

ORDER_WORDS = (
    "order", "track", "parcel", "package", "shipment", "shipped", "dispatch",
    "delivery", "delivered", "where is", "eta",
)
CUSTOMER_WORDS = ("customer", "client", "contact", "phone number", "email address")
STOCK_WORDS = ("stock", "inventory", "reorder", "warehouse", "low stock")
SUMMARY_WORDS = (
    "summary", "how many", "total revenue", "pending orders", "pending payments",
    "report", "overview", "today's numbers",
)


def _display_date(value: Any) -> str:
    if not value:
        return "not scheduled"
    if isinstance(value, (datetime, date)):
        return value.strftime("%d %b %Y")
    try:
        return datetime.fromisoformat(str(value)).strftime("%d %b %Y")
    except ValueError:
        return str(value)


def _money(value: Any) -> str:
    return f"₹{int(value):,}" if value is not None else "₹0"


def _title(value: Any) -> str:
    return str(value or "unknown").replace("_", " ").title()


def extract_order_number(text: str) -> str | None:
    match = AFTER_ORDER_RE.search(text)
    if match:
        candidate = match.group(1).strip()
        if any(char.isdigit() for char in candidate) and candidate.lower() not in NON_ORDER_WORDS:
            return candidate
    match = ORDER_TOKEN_RE.search(text)
    return match.group(1).strip() if match else None


def extract_email(text: str) -> str | None:
    match = EMAIL_RE.search(text)
    return match.group(0) if match else None


def extract_phone(text: str) -> str | None:
    match = PHONE_RE.search(text)
    return match.group(0) if match else None


def _order_filters(text: str) -> tuple[dict[str, str], str]:
    filters: dict[str, str] = {}

    def collect(match: re.Match[str]) -> str:
        label = re.sub(r"[\s_-]", "", match.group("label").lower())
        value = match.group("value")
        if value.lower() in {"and", "or", "customer", "product", "order", "sku"}:
            return match.group(0)
        key = ORDER_FILTER_KEYS[label]
        if key == "order_id" and DISPLAY_ORDER_RE.fullmatch(value):
            key = "number"
        filters[key] = value
        return " "

    return filters, ORDER_FILTER_RE.sub(collect, text)


def _describe_full_order(order: dict[str, Any]) -> str:
    status = _title(order.get("status"))
    delivery = (
        "Delivered"
        if status.lower() == "delivered"
        else f"Not delivered yet (currently {status.lower()})"
    )

    lines = [
        f"Order {order.get('number')} for {order.get('customer_name') or 'the customer'}:",
        f"Delivery status: {delivery}. Expected delivery: {_display_date(order.get('expected_at'))}.",
        f"Payment status: {_title(order.get('payment_status'))} — {_money(order.get('total'))} total.",
    ]

    if order.get("created_at"):
        lines.append(f"Placed on {_display_date(order.get('created_at'))}.")
    if order.get("updated_at"):
        lines.append(f"Last updated {_display_date(order.get('updated_at'))}.")
    if order.get("id"):
        lines.append(f"Order ID: {order['id']}.")
    if order.get("customer_id"):
        lines.append(f"Customer ID: {order['customer_id']}.")

    amounts = [
        f"subtotal {_money(order['subtotal'])}" if order.get("subtotal") is not None else None,
        f"tax {_money(order['tax'])}" if order.get("tax") is not None else None,
        f"shipping {_money(order['shipping'])}" if order.get("shipping") is not None else None,
        f"discount {_money(order['discount'])}" if order.get("discount") is not None else None,
    ]
    amounts = [amount for amount in amounts if amount]
    if amounts:
        lines.append("Bill: " + ", ".join(amounts) + f"; total {_money(order.get('total'))}.")

    payment = order.get("payment") or {}
    if payment:
        payment_bits = []
        if payment.get("amount") is not None:
            payment_bits.append(f"{_money(payment['amount'])} recorded")
        if payment.get("method"):
            payment_bits.append(f"method {_title(payment['method'])}")
        if payment.get("reference"):
            payment_bits.append(f"reference {payment['reference']}")
        if payment.get("due_at"):
            payment_bits.append(f"due {_display_date(payment['due_at'])}")
        if payment.get("paid_at"):
            payment_bits.append(f"paid {_display_date(payment['paid_at'])}")
        else:
            payment_bits.append("no full-payment date recorded")
        lines.append("Payment details: " + ", ".join(payment_bits) + ".")

    destination = order.get("city")
    if destination:
        channel = f" via {_title(order['channel'])}" if order.get("channel") else ""
        lines.append(f"Destination: {destination}{channel}.")

    items = order.get("items") or []
    if items:
        item_bits = []
        for item in items:
            description = f"{item.get('name')} × {item.get('quantity')}"
            if item.get("sku"):
                description += f" (SKU {item['sku']})"
            if item.get("unit_price") is not None:
                description += f" @ {_money(item['unit_price'])} each"
            item_bits.append(description)
        lines.append("Items: " + "; ".join(item_bits) + ".")

    contact = [
        value
        for value in (order.get("customer_email"), order.get("customer_phone"))
        if value
    ]
    if contact:
        lines.append("Customer contact: " + ", ".join(contact) + ".")
    if order.get("note"):
        lines.append(f"Note: {order['note']}.")

    return "\n".join(lines)


def _describe_order_row(order: dict[str, Any]) -> str:
    return (
        f"Order {order.get('number')} ({order.get('customer_name')}) — "
        f"{_title(order.get('status'))}, payment {_title(order.get('payment_status'))}, "
        f"{_money(order.get('total'))}, expected {_display_date(order.get('expected_at'))}."
    )


def _answer_order(
    message: str, customer_email: str | None, identifiers: dict[str, str] | None = None,
) -> tuple[str, list[str]]:
    filters = dict(identifiers or {})
    number = filters.pop("number", None)
    number_match = ORDER_NUMBER_RE.search(message)
    if not number:
        number = number_match[0] if number_match else None
    if not number and not filters:
        number = extract_order_number(EMAIL_RE.sub(" ", message))
    email = extract_email(message) or customer_email
    phone = extract_phone(re.sub(re.escape(number), " ", message, flags=re.IGNORECASE) if number else message)

    orders = db.find_orders(
        number=number, email=email, phone=phone, customer_name=None, limit=5, **filters,
    )
    if not orders:
        return (
            "I couldn't find an order matching those details. Check the order ID or number, "
            "customer ID, and product SKU. If you provide more than one, they must match the same order.",
            ["find_orders"],
        )

    if len(orders) == 1:
        details = db.get_order_details(orders[0]["number"])
        return (_describe_full_order(details or orders[0]), ["find_orders", "get_order_details"])

    return (
        "Here are the latest matching orders:\n"
        + "\n".join(_describe_order_row(order) for order in orders)
        + "\nAsk for an order number to see its full details.",
        ["find_orders"],
    )


def _answer_customer(message: str, customer_email: str | None) -> tuple[str, list[str]]:
    customer = db.find_customer(
        email=extract_email(message) or customer_email,
        phone=extract_phone(message),
        name=message if not extract_email(message) else None,
    )
    if not customer:
        return (
            "I couldn't find that customer. Try an email address, phone number, or name.",
            ["find_customer"],
        )
    recent = customer.get("recent_orders") or []
    orders_text = (
        " Recent orders: " + ", ".join(_describe_order_row(order) for order in recent)
        if recent
        else " No orders recorded yet."
    )
    return (
        f"{customer.get('name')} — {_title(customer.get('type'))} {_title(customer.get('status'))} "
        f"customer in {customer.get('city')}, {customer.get('state')}. "
        f"Contact: {customer.get('email')}, {customer.get('phone')}. "
        f"Lifetime value {_money(customer.get('lifetime_value'))} across "
        f"{customer.get('orders_count') or 0} orders.{orders_text}",
        ["find_customer"],
    )


def _answer_workspace(text: str) -> tuple[str, list[str]] | None:
    if re.search(r"\b(workspace details|business details|gstin)\b", text, re.IGNORECASE):
        details = db.workspace_details() or {}
        fields = {"business_name": "Business", "email": "Email", "phone": "Phone", "gstin": "GSTIN", "address": "Address", "currency": "Currency"}
        lines = [f"{label}: {details[key]}" for key, label in fields.items() if details.get(key)]
        return ("\n".join(lines) if lines else "Workspace details have not been set.", ["workspace_details"])

    if re.search(r"\b(recent activity|activity feed|what just happened)\b", text, re.IGNORECASE):
        rows = db.recent_activity()
        lines = [f"{row['title']} ({_display_date(row['created_at'])})" for row in rows]
        return ("Recent CRM activity:\n" + "\n".join(lines) if lines else "There is no recent activity.", ["recent_activity"])

    if re.search(r"\b(stock|inventory) (movements?|history|adjustments?|changes)\b", text, re.IGNORECASE):
        rows = db.recent_inventory()
        lines = [f"{row['name']} ({row['sku']}): {row['type']} {row['quantity']} at {row['warehouse']} on {_display_date(row['created_at'])}" for row in rows]
        return ("Recent stock movements:\n" + "\n".join(lines) if lines else "There are no stock movements.", ["recent_inventory"])

    if re.search(r"\bpayments?\b|\bcollections?\b|\bamounts? outstanding\b", text, re.IGNORECASE):
        data = db.payment_summary()
        return (
            f"{data.get('open_payments', 0)} payments are open, including {data.get('overdue_payments', 0)} past due. "
            f"Outstanding balance: {_money(data.get('outstanding'))}. Collected: {_money(data.get('collected'))}.",
            ["payment_summary"],
        )

    city = re.search(r"\bcustomers? (?:in|from) (.+)$", text, re.IGNORECASE)
    if city or re.search(r"\bcustomers? (?:by|across) (?:cities|city|location)\b", text, re.IGNORECASE):
        rows = db.customer_locations(city.group(1).strip(" ?!.") if city else "")
        lines = [f"{row['city'] or 'Unspecified city'}, {row['state'] or 'unspecified state'}: {row['customers']}" for row in rows]
        return ("Customer counts by city:\n" + "\n".join(lines) if lines else "No customers matched that city.", ["customer_locations"])

    lead = re.search(r"\b(?:find|search for|look up|show) (?:a )?lead (.+)$", text, re.IGNORECASE)
    if lead and lead.group(1).strip(" ?!.").lower() not in {"pipeline", "summary", "stages"}:
        rows = db.find_leads(lead.group(1).strip(" ?!."))
        lines = [f"{row['name']} ({row['city']}) - {_title(row['stage'])}, {_money(row['value'])}, expected to close {_display_date(row['expected_close_at'])}" for row in rows]
        return ("Matching leads:\n" + "\n".join(lines) if lines else "No leads matched that search.", ["find_leads"])
    if re.search(r"\b(leads?|pipeline|opportunities)\b", text, re.IGNORECASE):
        rows = db.lead_pipeline()
        lines = [f"{_title(row['stage'])}: {row['leads']} leads worth {_money(row['value'])}" for row in rows]
        return ("Lead pipeline by stage:\n" + "\n".join(lines) if lines else "There are no leads in the CRM.", ["lead_pipeline"])

    product = re.search(r"\b(?:find|search for|look up|show) (?:a )?product (.+)$", text, re.IGNORECASE)
    product = product or re.search(r"\b(?:price|stock) (?:of|for) (?:product )?(.+)$", text, re.IGNORECASE)
    if product or re.search(r"\b(products|catalogue|catalog|skus)\b", text, re.IGNORECASE):
        if product or not any(word in text.lower() for word in STOCK_WORDS):
            rows = db.find_products(product.group(1).strip(" ?!.") if product else "")
            lines = [f"{row['name']} ({row['sku']}): {_money(row['price'])}, {row['stock']} in stock, {_title(row['status'])}" for row in rows]
            return ("Products:\n" + "\n".join(lines) if lines else "No products matched that search.", ["find_products"])

    return None


def answer(message: str, customer_email: str | None = None) -> tuple[str, list[str]]:
    """Return (reply, tool names used) using deterministic CRM queries."""
    text = (message or "").strip()
    lowered = text.lower()

    identifiers, lookup_text = _order_filters(text)
    mentions_order = any(word in lowered for word in ORDER_WORDS)
    if (mentions_order and identifiers) or {"customer_id", "product_sku"} <= identifiers.keys():
        return _answer_order(lookup_text, customer_email, identifiers)
    if ORDER_NUMBER_RE.search(text) or (mentions_order and extract_order_number(text)):
        return _answer_order(text, customer_email)
    workspace_answer = _answer_workspace(text)
    if workspace_answer:
        return workspace_answer

    # Check summary/stock first: "How many orders are pending?" contains the
    # word "order" but is a summary question, not an order lookup.
    if any(word in lowered for word in SUMMARY_WORDS):
        summary = db.order_summary()
        totals = summary.get("totals") or {}
        by_status = ", ".join(
            f"{_title(row['status'])}: {row['count']}" for row in summary.get("by_status", [])
        )
        return (
            f"The CRM has {totals.get('total_orders', 0)} orders worth "
            f"{_money(totals.get('total_revenue', 0))} from "
            f"{totals.get('total_customers', 0)} customers. "
            f"Statuses — {by_status or 'none yet'}. "
            f"{totals.get('unpaid_payments', 0)} payments are still open.",
            ["order_summary"],
        )
    if any(word in lowered for word in STOCK_WORDS):
        products = db.low_stock_products()
        if not products:
            return "Every active product is above its reorder level right now.", ["low_stock_products"]
        lines = [
            f"{item['name']} ({item['sku']}): {item['stock']} left, reorder at "
            f"{item['reorder_level']} — {item['warehouse']}."
            for item in products
        ]
        return "Low stock: " + " ".join(lines), ["low_stock_products"]
    if any(word in lowered for word in ORDER_WORDS):
        return _answer_order(text, customer_email)
    if any(word in lowered for word in CUSTOMER_WORDS):
        return _answer_customer(text, customer_email)

    return (
        "I can help with CRM questions. Try asking: 'Where is order UH-1001?', "
        "'Show low stock products', 'How many orders are pending?', "
        "'Show the lead pipeline', 'Show pending payments', or 'Show customers by city'.",
        [],
    )
