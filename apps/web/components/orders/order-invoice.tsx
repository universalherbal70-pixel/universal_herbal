"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Banknote, MapPin, Printer } from "lucide-react";
import type { Customer, Order, Payment, PaymentMethod, WorkspaceSettings } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { SampleMark } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { getCustomer, getOrder, getPaymentForOrder, getWorkspaceSettings } from "@/lib/api";

const paymentMethods: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  "bank-transfer": "Bank transfer",
  cash: "Cash",
  cod: "Cash on delivery",
};

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(value: number): string {
  if (value < 20) return ONES[value];
  return `${TENS[Math.floor(value / 10)]}${value % 10 ? " " + ONES[value % 10] : ""}`;
}

function threeDigits(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  return `${hundreds ? ONES[hundreds] + " Hundred" + (rest ? " " : "") : ""}${rest ? twoDigits(rest) : ""}`;
}

/** Indian numbering: crore, lakh, thousand, hundred. */
function amountInWords(value: number): string {
  const rupees = Math.round(Math.abs(value));
  if (rupees === 0) return "Zero Rupees Only";
  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(" ")} Rupees Only`;
}

export function OrderInvoice({ id }: { id: string }) {
  const [invoice, setInvoice] = useState<{
    order: Order;
    customer: Customer;
    payment: Payment | null;
    settings: WorkspaceSettings;
  }>();
  const [failure, setFailure] = useState<{ id: string; message: string }>();

  useEffect(() => {
    let active = true;
    const orderRequest = getOrder(id);
    Promise.all([
      orderRequest,
      orderRequest.then((order) => getCustomer(order.customerId)),
      getPaymentForOrder(id),
      getWorkspaceSettings(),
    ]).then(
      ([order, customer, payment, settings]) => {
        if (active) setInvoice({ order, customer, payment, settings });
      },
      (error: unknown) => {
        if (active) setFailure({ id, message: error instanceof Error ? error.message : "Unable to load invoice." });
      },
    );
    return () => { active = false; };
  }, [id]);

  if (invoice?.order.id !== id) {
    return failure?.id === id ? (
      <EmptyState
        title="Could not load invoice"
        description={failure.message}
        action={<Link href="/orders" className="btn-primary"><ArrowLeft className="size-4" /> All orders</Link>}
      />
    ) : (
      <p role="status" className="card p-5 text-sm text-muted">Loading invoice…</p>
    );
  }

  const { order, customer, payment, settings } = invoice;
  const businessName = settings.businessName;
  const contacts = [settings.phone, settings.email].filter(Boolean).join(" · ");
  const paymentStatus = payment?.status ?? order.paymentStatus;
  const paymentMethod = payment?.method ?? order.paymentMethod;
  const cityLine = [customer.address.city, customer.address.state, customer.address.postalCode]
    .filter(Boolean)
    .join(", ");
  const itemCount = order.items.reduce((count, item) => count + item.quantity, 0);

  const summaryRows = [
    { label: "Subtotal", value: currency(order.subtotal) },
    ...(order.discount > 0 ? [{ label: "Discount", value: "−" + currency(order.discount) }] : []),
    { label: "Shipping", value: order.shipping === 0 ? "Free" : currency(order.shipping) },
    { label: "Tax", value: currency(order.tax) },
  ];

  const invoiceNumber = order.number.replace(/^#/, "");

  return (
    <div className="invoice-page space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest"
        >
          <ArrowLeft className="size-4" /> All orders
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className="btn-primary">
            <Printer className="size-4" /> Print / Save PDF
          </button>
        </div>
      </div>

      <article
        aria-label={`Invoice for order ${order.number}`}
        className="invoice-document mx-auto w-full max-w-[880px] overflow-hidden rounded-[26px] border border-line/80 bg-surface shadow-card"
      >
        <div className="h-1.5 bg-[linear-gradient(90deg,var(--forest),var(--emerald)_55%,var(--gold))]" />

        <div className="px-6 pb-8 pt-7 sm:px-10 sm:pb-10 sm:pt-9">
          {/* Brand + invoice heading */}
          <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-forest text-gold shadow-[0_10px_24px_-14px_rgba(8,39,29,0.9)]">
                <SampleMark className="size-8" />
              </span>
              <div className="min-w-0">
                <p className="display text-[22px] leading-none text-ink">{businessName}</p>
                <div className="mt-2.5 space-y-0.5 text-[10.5px] leading-relaxed text-muted">
                  {settings.address ? <p className="whitespace-pre-line">{settings.address}</p> : null}
                  {contacts ? <p>{contacts}</p> : null}
                  {settings.gstin ? <p className="font-semibold text-ink-soft">GSTIN {settings.gstin}</p> : null}
                </div>
              </div>
            </div>

            <div className="sm:text-right">
              <p className="display text-[40px] leading-none tracking-tight text-forest sm:text-[46px]">Invoice</p>
              <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.18em] text-muted">
                No. {invoiceNumber}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 sm:justify-end">
                <StatusBadge kind="payment" value={paymentStatus} />
                <StatusBadge kind="order" value={order.status} />
              </div>
            </div>
          </header>

          {/* Billed to / ship to / meta */}
          <section className="mt-8 grid gap-6 border-t border-line/70 pt-6 sm:grid-cols-[1fr_1fr_auto]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest">Billed to</p>
              <p className="mt-2 text-[13px] font-bold text-ink">{order.customerName}</p>
              {customer.company ? <p className="text-[11px] text-ink-soft">{customer.company}</p> : null}
              <div className="mt-3 space-y-0.5 text-[10.5px] leading-relaxed text-muted">
                {customer.address.line1 ? <p>{customer.address.line1}</p> : null}
                {cityLine ? <p>{cityLine}</p> : null}
                {customer.address.country ? <p>{customer.address.country}</p> : null}
                {customer.phone ? <p className="mt-2">{customer.phone}</p> : null}
                {customer.email ? <p className="break-all">{customer.email}</p> : null}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest">Deliver to</p>
              <p className="mt-2 text-[13px] font-bold text-ink">{order.customerName}</p>
              <div className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  {customer.address.line1 ? <p>{customer.address.line1}</p> : null}
                  {cityLine ? <p>{cityLine}</p> : null}
                  {customer.address.country ? <p>{customer.address.country}</p> : null}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[10.5px] sm:grid-cols-1 sm:text-right">
              <div>
                <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Invoice date</dt>
                <dd className="mt-0.5 font-semibold text-ink">{formatDate(order.createdAt)}</dd>
              </div>
              {payment ? (
                <div>
                  <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Due date</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{formatDate(payment.dueAt)}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Order</dt>
                <dd className="mt-0.5 font-semibold text-ink">{order.number}</dd>
              </div>
              <div>
                <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Payment</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {paymentMethods[paymentMethod] ?? paymentMethod}
                </dd>
              </div>
              {payment?.reference ? (
                <div>
                  <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Payment reference</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{payment.reference}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {/* Line items */}
          <section className="mt-8">
            <div className="overflow-hidden rounded-2xl border border-line/80">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-forest text-cream">
                    <th className="px-4 py-3 text-[9px] font-bold uppercase tracking-[0.16em] sm:px-5">Item</th>
                    <th className="px-3 py-3 text-right text-[9px] font-bold uppercase tracking-[0.16em]">Qty</th>
                    <th className="hidden px-3 py-3 text-right text-[9px] font-bold uppercase tracking-[0.16em] sm:table-cell">
                      Rate
                    </th>
                    <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.16em] sm:px-5">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {order.items.map((item, index) => (
                    <tr key={item.productId + "-" + index} className="align-top">
                      <td className="px-4 py-3.5 sm:px-5">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="hidden size-8 shrink-0 rounded-lg sm:block"
                            style={{
                              background: "linear-gradient(140deg, " + item.accent[0] + ", " + item.accent[1] + ")",
                            }}
                          />
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-ink">{item.name}</p>
                            <p className="mt-0.5 text-[9.5px] uppercase tracking-[0.1em] text-muted">{item.sku}</p>
                            <p className="mt-0.5 text-[10px] text-muted sm:hidden">
                              {currency(item.unitPrice)} each
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right text-[12px] font-medium text-ink-soft tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="hidden px-3 py-3.5 text-right text-[12px] text-ink-soft tabular-nums sm:table-cell">
                        {currency(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[12px] font-semibold text-ink tabular-nums sm:px-5">
                        {currency(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[10px] text-muted">
              {order.items.length} product {order.items.length === 1 ? "line" : "lines"} · {itemCount}{" "}
              {itemCount === 1 ? "unit" : "units"}
            </p>
          </section>

          {/* Totals + payment note */}
          <section className="mt-6 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(220px,300px)]">
            <div className="space-y-4">
              <div className="rounded-2xl border border-line/70 bg-paper/40 p-4">
                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                  <Banknote className="size-3.5" aria-hidden="true" /> Amount in words
                </p>
                <p className="mt-1.5 text-[11.5px] font-semibold leading-relaxed text-ink-soft">
                  {amountInWords(order.total)}
                </p>
              </div>

              {order.note ? (
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Order note</p>
                  <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-ink-soft">
                    {order.note}
                  </p>
                </div>
              ) : null}


            </div>

            <div className="rounded-2xl border border-line/80 bg-surface p-4">
              <dl className="space-y-2.5 text-[11.5px]">
                {summaryRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{row.label}</dt>
                    <dd className="text-right font-medium text-ink tabular-nums">{row.value}</dd>
                  </div>
                ))}
                <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-forest px-3 py-2.5 text-cream">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.14em]">Total</dt>
                  <dd className="display text-[19px] leading-none text-cream tabular-nums">
                    {currency(order.total)}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[10px]">
                <span className="text-muted">Payment status</span>
                <StatusBadge kind="payment" value={paymentStatus} />
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="mt-9 flex flex-col gap-6 border-t border-line/70 pt-5 sm:flex-row sm:items-end sm:justify-between">
            {contacts ? <p className="text-[10.5px] text-muted">Invoice enquiries · {contacts}</p> : <div />}
            <div className="sm:text-right">
              <p className="display text-[15px] text-forest">Thank you for your order</p>
              <div className="mt-7 inline-block min-w-[9rem] border-t border-ink/25 pt-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                Authorised signature
              </div>
            </div>
          </footer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 bg-paper/50 px-6 py-3 text-[9.5px] text-muted sm:px-10">
          <span>Computer generated invoice · no signature required for digital copies.</span>
          <Link href={`/customers/${order.customerId}`} className="inline-flex items-center gap-1 font-semibold text-forest hover:underline print:hidden">
            Customer profile <ArrowRight className="size-3" />
          </Link>
        </div>
      </article>
    </div>
  );
}
