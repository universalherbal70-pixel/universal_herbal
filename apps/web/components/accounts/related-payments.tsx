"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { currency } from "@herbal/shared";
import type { Order, Payment } from "@herbal/types";
import { listPayments } from "@/lib/api";
import { CompanyRecords } from "./company-records";

export function RelatedPayments({ orders }: { orders: Order[] }) {
  const [payments, setPayments] = useState<Payment[] | null>();
  const hasOrders = orders.length > 0;
  useEffect(() => {
    if (!hasOrders) return;
    let active = true;
    listPayments().then(({ data }) => { if (active) setPayments(data); })
      .catch(() => { if (active) setPayments(null); });
    return () => { active = false; };
  }, [hasOrders]);

  const orderIds = new Set(orders.map(order => order.id));
  const relatedPayments = payments?.filter(payment => orderIds.has(payment.orderId)) ?? [];
  return (
    <CompanyRecords kind="payments" rows={relatedPayments} fields={row => [row.orderNumber, row.reference, row.status]}
      addAction={<Link className="text-sm font-semibold hover:underline" href="/finance/order-payments">Manage</Link>}
      emptyText={hasOrders && payments === undefined ? "Loading payments..." : payments === null ? "Payments unavailable." : "No payments for linked contacts' orders."}>
      {row => <Link href={"/orders/" + encodeURIComponent(row.orderId)} className="block">
        <strong>{row.orderNumber}</strong> &middot; {currency(row.amount)}
        <span className="block text-xs text-muted">{row.customerName} &middot; {row.status}</span>
      </Link>}
    </CompanyRecords>
  );
}
