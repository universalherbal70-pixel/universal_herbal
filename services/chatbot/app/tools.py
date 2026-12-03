"""Gemini function-calling tools. Every tool is a read-only CRM query."""

from __future__ import annotations

import inspect
from typing import Any, Callable

from google.genai import types

from . import db

SYSTEM_INSTRUCTION = """\
You are the assistant inside Universal Herbal's CRM. Answer questions about
customers, leads, orders, payments, products, stock and CRM activity using ONLY data returned by the
tools. Never invent an order number, status, date, amount or customer detail.

Rules:
- Order counts and revenue -> order_summary. Payment totals, overdue counts and collections -> payment_summary.
- Customer groups by city -> customer_locations. Lead totals by stage -> lead_pipeline.
- Product names, SKUs or prices -> find_products. Stock movements -> recent_inventory.
- For order lookups, pass every identifier supplied to one find_orders call. A CRM order ID is order_id, a displayed order number is number, a customer record ID is customer_id, and a product SKU is product_sku. These filters must match the same order.
- "Where is my order?" / "track my order" -> call find_orders. If the user gave
  no identifier, call it with no arguments to list the most recent orders, then
  ask which order they mean. For one matching order, call get_order_details with
  its returned order number. For multiple matches, list them and ask which order to open.
  For the exact order, report whether the order is
  delivered or not, its current status, payment status, subtotal/tax/shipping/
  discount/total, each item with SKU, quantity and unit price, expected and
  placed dates, destination, payment method, amount, reference and dates, plus
  customer contact details and any note.
- Report dates, totals and statuses exactly as the tools return them.
- If a lookup returns an error or no rows, say so and ask for an order number,
  email address or phone number. Do not guess.
- Keep replies short, warm and plain-text (no markdown tables).
"""


def _string(description: str) -> types.Schema:
    return types.Schema(type=types.Type.STRING, description=description)


def _object(properties: dict[str, types.Schema], required: list[str] | None = None) -> types.Schema:
    return types.Schema(
        type=types.Type.OBJECT,
        properties=properties,
        required=required or [],
    )


LIMIT = _string("Maximum number of records to return, between 1 and 20. Default 5.")

FUNCTION_DECLARATIONS = [
    types.FunctionDeclaration(
        name="find_orders",
        description=(
            "Find CRM orders by order ID, order number, customer ID, product SKU, customer "
            "email, phone number, name, or status. All provided filters must match."
        ),
        parameters=_object(
            {
                "number": _string("Order number, e.g. UH-1001. Partial matches are allowed."),
                "order_id": _string("Exact internal CRM order ID."),
                "customer_id": _string("Exact CRM customer record ID."),
                "product_sku": _string("Exact SKU of a product on the order."),
                "email": _string("Customer email address. Partial matches are allowed."),
                "phone": _string("Customer phone number. Digits only is fine."),
                "customer_name": _string("Customer name. Partial matches are allowed."),
                "status": _string("Order status such as pending, packed, shipped or delivered."),
                "limit": _string("Maximum number of orders to return (1-20)."),
            }
        ),
    ),
    types.FunctionDeclaration(
        name="get_order_details",
        description=(
            "Get one order's full details: customer, status, payment status, total, "
            "expected delivery date, line items and payment reference."
        ),
        parameters=_object(
            {"number": _string("Exact order number, e.g. UH-1001.")},
            required=["number"],
        ),
    ),
    types.FunctionDeclaration(
        name="find_customer",
        description="Find a customer profile with their five most recent orders.",
        parameters=_object(
            {
                "email": _string("Customer email address."),
                "phone": _string("Customer phone number."),
                "name": _string("Customer name."),
            }
        ),
    ),
    types.FunctionDeclaration(
        name="order_summary",
        description="Get order counts by status, total revenue, customer count and unpaid payments.",
        parameters=_object({}),
    ),
    types.FunctionDeclaration(
        name="low_stock_products",
        description="List active products whose stock is at or below the reorder level.",
        parameters=_object({"limit": LIMIT}),
    ),
    types.FunctionDeclaration(
        name="workspace_details",
        description="Get the business name, contact details, GSTIN and address from CRM settings.",
        parameters=_object({}),
    ),
    types.FunctionDeclaration(
        name="customer_locations",
        description="Count CRM customers by city and state, optionally filtered to a city.",
        parameters=_object({"city": _string("Optional city name."), "limit": LIMIT}),
    ),
    types.FunctionDeclaration(
        name="find_products",
        description="Find products by name, SKU, or category, including price and stock.",
        parameters=_object({"query": _string("Product name, SKU, or category."), "limit": LIMIT}),
    ),
    types.FunctionDeclaration(
        name="lead_pipeline",
        description="Summarize lead count and opportunity value by stage.",
        parameters=_object({}),
    ),
    types.FunctionDeclaration(
        name="find_leads",
        description="Find leads by name, company, or city without contact details.",
        parameters=_object({"query": _string("Lead name, company, or city."), "limit": LIMIT}, required=["query"]),
    ),
    types.FunctionDeclaration(
        name="payment_summary",
        description="Get outstanding and collected totals and counts of open and overdue payments.",
        parameters=_object({}),
    ),
    types.FunctionDeclaration(
        name="recent_inventory",
        description="List recent product inventory movements with quantity and warehouse.",
        parameters=_object({"limit": LIMIT}),
    ),
    types.FunctionDeclaration(
        name="recent_activity",
        description="List recent CRM activity titles and timestamps.",
        parameters=_object({"limit": LIMIT}),
    ),
]

TOOLS = [types.Tool(function_declarations=FUNCTION_DECLARATIONS)]

TOOL_FUNCTIONS: dict[str, Callable[..., Any]] = {
    "find_orders": db.find_orders,
    "get_order_details": db.get_order_details,
    "find_customer": db.find_customer,
    "order_summary": db.order_summary,
    "low_stock_products": db.low_stock_products,
    "workspace_details": db.workspace_details,
    "customer_locations": db.customer_locations,
    "find_products": db.find_products,
    "lead_pipeline": db.lead_pipeline,
    "find_leads": db.find_leads,
    "payment_summary": db.payment_summary,
    "recent_inventory": db.recent_inventory,
    "recent_activity": db.recent_activity,
}


def execute_tool(name: str, args: dict[str, Any] | None) -> str:
    """Run one fixed CRM query and return JSON for the Gemini tool response."""
    function = TOOL_FUNCTIONS.get(name)
    if function is None:
        return db.as_json({"error": f"Unknown tool: {name}"})

    allowed = set(inspect.signature(function).parameters)
    clean = {key: value for key, value in (args or {}).items() if key in allowed}
    try:
        return db.as_json(function(**clean))
    except Exception:  # Keep backend errors out of model input.
        return db.as_json({"error": "CRM lookup failed"})
