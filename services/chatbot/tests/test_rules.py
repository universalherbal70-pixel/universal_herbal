"""Unit tests for the database-backed fallback answers (no database needed)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import rules  # noqa: E402

SAMPLE_ORDER = {
    "number": "UH-1001",
    "customer_name": "Aarav Sharma",
    "status": "shipped",
    "payment_status": "paid",
    "payment_method": "upi",
    "total": 2499,
    "city": "Pune",
    "channel": "web",
    "expected_at": "2026-12-04T00:00:00",
    "created_at": "2026-11-30T00:00:00",
    "item_count": 2,
}


class ExtractionTests(unittest.TestCase):
    def test_order_number_after_keyword(self) -> None:
        self.assertEqual(rules.extract_order_number("Where is order UH-1001?"), "UH-1001")

    def test_order_number_without_digits_is_ignored(self) -> None:
        self.assertIsNone(rules.extract_order_number("Where is my order status?"))

    def test_email_and_phone(self) -> None:
        self.assertEqual(rules.extract_email("ask meera@example.com please"), "meera@example.com")
        self.assertIsNotNone(rules.extract_phone("call +91 98765 43210"))


class AnswerTests(unittest.TestCase):
    def test_where_is_my_order_reads_recent_orders_from_crm(self) -> None:
        with patch.object(rules.db, "find_orders", return_value=[SAMPLE_ORDER]) as lookup, patch.object(
            rules.db, "get_order_details", return_value=SAMPLE_ORDER
        ):
            reply, tools = rules.answer("Where is my order?")
        self.assertIn("UH-1001", reply)
        self.assertIn("shipped", reply)
        self.assertEqual(tools, ["find_orders", "get_order_details"])
        lookup.assert_called_once_with(
            number=None, email=None, phone=None, customer_name=None, limit=5
        )

    def test_pending_orders_is_a_summary_not_an_order_lookup(self) -> None:
        summary = {
            "by_status": [{"status": "pending", "count": 9, "revenue": 8578}],
            "totals": {
                "total_orders": 101,
                "total_revenue": 90856,
                "total_customers": 4,
                "unpaid_payments": 57,
            },
        }
        with patch.object(rules.db, "order_summary", return_value=summary), patch.object(
            rules.db, "find_orders", side_effect=AssertionError("should not look up orders")
        ):
            reply, tools = rules.answer("How many orders are pending?")
        self.assertIn("101 orders", reply)
        self.assertEqual(tools, ["order_summary"])

    def test_order_number_returns_full_details(self) -> None:
        detailed = dict(SAMPLE_ORDER, items=[{"name": "Ashwagandha", "quantity": 2}])
        with patch.object(rules.db, "find_orders", return_value=[SAMPLE_ORDER]), patch.object(
            rules.db, "get_order_details", return_value=detailed
        ):
            reply, _ = rules.answer("Track order UH-1001")
        self.assertIn("04 Dec 2026", reply)
        self.assertIn("Ashwagandha × 2", reply)


if __name__ == "__main__":
    unittest.main()
