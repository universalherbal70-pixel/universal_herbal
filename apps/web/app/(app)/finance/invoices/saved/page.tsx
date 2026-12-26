"use client";

import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDate } from "@herbal/shared";
import type { BusinessAddress, SavedInvoice } from "@herbal/types";
import { InvoiceTotals } from "@/components/inventory/invoice-lines";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { listInvoices } from "@/lib/api";

const invoiceDate = (value: string) => formatDate(`${value}T00:00:00`);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function SalesInvoicesPage() {
  const { state, user, hydrated } = useCrm();
  const [saved, setSaved] = useState<SavedInvoice[]>();
  const [selected, setSelected] = useState<SavedInvoice>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    listInvoices(controller.signal).then(
      (records) => { if (!controller.signal.aborted) {
        setSaved(records);
        const id = new URLSearchParams(window.location.search).get("invoiceId");
        if (id) setSelected(records.find(row => row.id === id));
      } },
      (cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load saved invoices."); },
    );
    return () => controller.abort();
  }, [attempt, userId]);

  const entries = [
    ...(saved ?? []).map((invoice) => ({ kind: "saved" as const, invoice })),
    ...state.orders.map((order) => ({ kind: "order" as const, order })),
  ];
  const pagination = usePagination(entries);
  const rowClass = "flex w-full flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-left text-sm transition hover:bg-paper";

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Finance" title="Sales Invoices" description="Create and view printable sales invoices."
        actions={<Link href="/finance/invoices/new" className="btn-primary"><Plus className="size-3.5" /> Create Invoice</Link>} />
      {error && <div className="card flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-rose">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry</button>
      </div>}
      {!hydrated || (!saved && !error) ? <p role="status" className="text-sm text-muted">Loading invoices…</p> : entries.length ? (
        <>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {pagination.items.map((entry) => entry.kind === "saved" ? (
              <li key={`saved-${entry.invoice.id}`}>
                <button type="button" className={rowClass} onClick={() => setSelected(entry.invoice)}>
                  <InvoiceRow title={entry.invoice.subject} subtitle={`${entry.invoice.number} · ${entry.invoice.accountName}`} date={invoiceDate(entry.invoice.invoiceDate)} />
                </button>
              </li>
            ) : (
              <li key={`order-${entry.order.id}`}>
                <Link href={`/orders/${entry.order.id}/invoice`} className={rowClass}>
                  <InvoiceRow title={`Invoice ${entry.order.number}`} subtitle={entry.order.customerName} date={formatDate(entry.order.createdAt)} />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination label="Invoice pages" {...pagination} />
        </>
      ) : !error && <EmptyState title="No invoices yet" />}
      {selected && <Modal open onClose={() => setSelected(undefined)} title={selected.subject} description={selected.number} size="lg"
        footer={selected.orderId && <Link href={`/orders/${selected.orderId}/invoice`} className="btn-secondary">Open sales order invoice</Link>}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Account", selected.accountName],
            ["Owner", selected.ownerName],
            ["Invoice date", invoiceDate(selected.invoiceDate)],
            ["Due date", selected.dueDate && invoiceDate(selected.dueDate)],
            ["Status", selected.status[0].toUpperCase() + selected.status.slice(1)],
            ["Contact", selected.contactName],
            ["Deal", selected.dealName],
            ["Purchase order", selected.purchaseOrder],
            ["Sales commission", selected.salesCommission != null && money.format(selected.salesCommission)],
            ["Excise duty", selected.exciseDuty != null && money.format(selected.exciseDuty)],
            ["Billing address", addressText(selected.billingAddress)],
            ["Shipping address", addressText(selected.shippingAddress)],
          ].map(([label, value]) => value && (
            <div key={label as string} className="min-w-0">
              <dt className="text-xs font-bold text-muted">{label}</dt>
              <dd className="mt-1 break-words text-sm text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {(Boolean(selected.lines?.length) || selected.adjustment != null) && (
          <div className="mt-5 space-y-4">
            {Boolean(selected.lines?.length) && <div className="overflow-x-auto rounded-xl border border-line">
              <table className="data-table min-w-[540px]">
                <thead><tr><th>Product</th><th>Quantity</th><th>List price</th><th>Discount</th><th>Tax</th></tr></thead>
                <tbody>{selected.lines?.map((line, index) => (
                  <tr key={index}>
                    <td><p className="font-semibold">{line.productName}</p>
                      {line.description && <p className="whitespace-pre-wrap text-xs text-muted">{line.description}</p>}</td>
                    <td>{line.quantity}</td><td>{money.format(line.unitPrice)}</td>
                    <td>{money.format(line.discount)}</td><td>{money.format(line.tax)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
            <div className="flex justify-end"><InvoiceTotals lines={selected.lines ?? []} adjustment={selected.adjustment} /></div>
          </div>
        )}
        {selected.terms && <div className="mt-5">
          <h3 className="text-xs font-bold text-muted">Terms and Conditions</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{selected.terms}</p>
        </div>}
        {selected.description && <div className="mt-5">
          <h3 className="text-xs font-bold text-muted">Description</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{selected.description}</p>
        </div>}
      </Modal>}
    </div>
  );
}

function InvoiceRow({ title, subtitle, date }: { title: string; subtitle: string; date: string }) {
  return <>
    <FileText aria-hidden="true" className="size-5 shrink-0 text-emerald" />
    <span className="min-w-0 flex-1">
      <span className="block truncate font-semibold text-ink">{title}</span>
      <span className="block truncate text-muted">{subtitle}</span>
    </span>
    <span className="text-ink-soft">{date}</span>
  </>;
}

function addressText({ building, line1, city, state, postalCode, country, latitude, longitude }: BusinessAddress) {
  const coordinates = [latitude, longitude].filter((value) => value != null).join(", ");
  return [building, line1, city, state, postalCode, country, coordinates].filter(Boolean).join(", ");
}
