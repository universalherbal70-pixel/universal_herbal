"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { formatDate } from "@herbal/shared";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";

export default function DocumentsPage() {
  const { state } = useCrm();
  const orders = state.orders;

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Sales" title="Documents" description="Open and print invoices for your CRM orders." />
      {orders.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {orders.map((order) => (
            <li key={order.id}>
              <Link href={`/orders/${order.id}/invoice`} className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm transition hover:bg-paper">
                <FileText aria-hidden="true" className="size-5 shrink-0 text-emerald" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">Invoice {order.number}</span>
                  <span className="block truncate text-muted">{order.customerName}</span>
                </span>
                <span className="text-ink-soft">{formatDate(order.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No order invoices yet" />}
    </div>
  );
}
