"use client";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Banknote, FileText, FlaskConical, MapPin, Truck } from "lucide-react";
import { isChemicalCategory } from "@herbal/types";
import type { Order, OrderStatus, PaymentMethod } from "@herbal/types";
import { currency, formatDate, formatDateTime, orderStatusLabels } from "@herbal/shared";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { getOrder } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { orderCatalogue, orderCatalogues, orderChemicalIdentifiers } from "@/lib/orders";
import { OrderWorkspace } from "./order-workspace";
import { CourierDrawer } from "./courier-drawer";

const deliverySteps = [
  { status: "pending", label: "Order placed" },
  { status: "confirmed", label: "Confirmed" },
  { status: "packed", label: "Packed" },
  { status: "shipped", label: orderStatusLabels.shipped },
  { status: "delivered", label: "Delivered" },
] as const;

const paymentMethods: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  "bank-transfer": "Bank transfer",
  cash: "Cash",
  cod: "Cash on delivery",
};

export function OrderDetail({ id }: { id: string }) {
  const { state, user, hydrated, updateOrderStatus, markOrderPaid } = useCrm();
  const { toast } = useToast();
  const [busy, setBusy] = useState<"delivery" | "payment" | null>(null);
  const [courierPanel, setCourierPanel] = useState<{ id: string; open: boolean }>();
  const cachedOrder = state.orders.find((item) => item.id === id);
  const [lookup, setLookup] = useState<{ id: string; order: Order } | { id: string; error: string }>();
  const result = lookup?.id === id ? lookup : undefined;
  const order = cachedOrder ?? (result && "order" in result ? result.order : undefined);

  useEffect(() => {
    if (!hydrated || cachedOrder) return;
    let active = true;
    getOrder(id).then(
      (order) => { if (active) setLookup({ id, order }); },
      (error: unknown) => {
        if (active) setLookup({ id, error: error instanceof Error ? error.message : "Unable to load this order." });
      },
    );
    return () => { active = false; };
  }, [cachedOrder, hydrated, id]);

  if (!order) {
    return result && "error" in result ? (
      <EmptyState
        title="Could not load order"
        description={result.error}
        action={<Link href="/orders" className="btn-primary"><ArrowLeft className="size-4" /> Back to Sales Orders</Link>}
      />
    ) : (
      <p role="status" className="card p-5 text-sm text-muted">Loading order details…</p>
    );
  }

  const customer = state.customers.find((item) => item.id === order.customerId);
  const cityLine = [order.city, customer?.address.state, customer?.address.postalCode].filter(Boolean).join(", ");
  const products = new Map(state.products.map((product) => [product.id, product]));
  const catalogue = orderCatalogue(order, products);
  const lines = order.items.map(item => {
    const product = products.get(item.productId);
    return { item, identifiers: product && isChemicalCategory(product.category) ? orderChemicalIdentifiers(product) : "" };
  });
  const warehouses = [...new Set(order.items.flatMap((item) => {
    const warehouse = products.get(item.productId)?.warehouse;
    return warehouse ? [warehouse] : [];
  }))];
  const currentStep = deliverySteps.findIndex((step) => step.status === order.status);
  const nextStep = currentStep >= 0 ? deliverySteps[currentStep + 1] : undefined;
  const isCancelled = order.status === "cancelled";
  const isDelivered = order.status === "delivered";
  const canRecordPayment = !isCancelled && ["pending", "partial", "overdue"].includes(order.paymentStatus);
  const itemCount = order.items.reduce((count, item) => count + item.quantity, 0);
  const priceRows = [
    { label: "Subtotal", value: currency(order.subtotal) },
    { label: "Shipping", value: order.shipping === 0 ? "Free" : currency(order.shipping) },
    { label: "Tax", value: currency(order.tax) },
    ...(order.discount > 0 ? [{ label: "Discount", value: "−" + currency(order.discount) }] : []),
  ];

  const advance = async (status: OrderStatus, label: string) => {
    if (busy) return;
    setBusy("delivery");
    try {
      if (await updateOrderStatus(order.id, status)) {
        toast({ title: "Order marked " + label.toLowerCase() });
      }
    } finally {
      setBusy(null);
    }
  };

  const recordPayment = async () => {
    if (busy) return;
    setBusy("payment");
    try {
      if (await markOrderPaid(order.id)) toast({ title: "Payment recorded", description: order.number });
    } finally {
      setBusy(null);
    }
  };

  const header = <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
      <Link href="/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
        <ArrowLeft className="size-4" /> Sales Orders
      </Link>
      <span className="chip bg-mint text-forest ring-emerald/20">{orderCatalogues[catalogue]}</span>
    </div>
    <div className="space-y-3 p-4 text-sm">
      <div className="flex items-center gap-3">
        <Truck className="size-8 shrink-0 rounded-full bg-paper-deep p-2" />
        <div className="min-w-0">
          <p className="text-xs text-muted">{order.number}</p>
          {order.name && <p className="font-semibold break-words">{order.name}</p>}
          <h1 className="text-lg font-semibold">{order.customerName}</h1>
        </div>
      </div>
      {order.quoteId && <Link href={`/inventory/quotes/${encodeURIComponent(order.quoteId)}`} className="text-forest hover:underline">View quotation</Link>}
      <p className="font-semibold">{currency(order.total)} &middot; {itemCount} {itemCount === 1 ? "item" : "items"}</p>
      <p className="text-muted">{isCancelled ? "Order cancelled" : isDelivered ? "Order delivered" : "Expected " + formatDate(order.expectedAt)}</p>
      <div className="flex flex-wrap items-center gap-2">Status <StatusBadge kind="order" value={order.status} /></div>
      {nextStep && (order.status === "packed" ? hasAdminAccess(user?.role) ?
        <button type="button" className="btn-primary w-full" onClick={() => setCourierPanel({ id, open: true })}>
          {order.courierPartner ? "Review courier and ship" : "Assign courier and ship"}
        </button> : <p className="text-muted">Waiting for courier assignment.</p>
        : <button type="button" disabled={busy !== null} className="btn-primary w-full" onClick={() => void advance(nextStep.status, nextStep.label)}>
          {busy === "delivery" ? "Updating..." : "Mark " + nextStep.label.toLowerCase()}
          <ArrowRight className="size-4" />
        </button>)}
      <div className="flex flex-wrap gap-2">
          {(order.status === "shipped" || order.status === "delivered") &&
            <Link href={`/logistics?section=tracking&search=${encodeURIComponent(order.number)}`} className="btn-secondary">
              View in Logistics
            </Link>}
          {isDelivered && order.paymentStatus === "paid" &&
            <Link href={`/support/cases?new=1&orderId=${encodeURIComponent(order.id)}`} className="btn-secondary">New ticket</Link>}
          <Link href={`/orders/${order.id}/invoice`} className="btn-secondary">
            <FileText className="size-4" /> View invoice
          </Link>
      </div>
    </div>
  </>;

  return (
    <>
      <OrderWorkspace key={order.id} salesOrder={order} header={header} overview={<>
          <section className="card overflow-hidden" aria-labelledby="order-items">
            <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-4 sm:px-6">
              <h2 id="order-items" className="section-title">Items ordered</h2>
              <span className="text-xs text-muted">{lines.length} {lines.length === 1 ? "line" : "lines"}</span>
            </header>
            {lines.length ? (
              <ul className="divide-y divide-line/70">
                {lines.map(({ item, identifiers }, index) => (
                  <li key={item.productId + "-" + index} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 sm:px-6">
                    <span aria-hidden="true" className="hidden size-11 sm:grid place-items-center rounded-xl bg-mint text-emerald sm:size-14">
                      <FlaskConical className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-ink">{item.name}</p>
                      <p className="mt-1 text-xs text-muted">{[item.sku, identifiers].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1 text-xs text-muted">Qty {item.quantity} · {currency(item.unitPrice)} each</p>
                    </div>
                    <p className="text-right text-sm font-semibold text-ink tabular-nums">{currency(item.quantity * item.unitPrice)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-muted sm:px-6">No items on this order.</p>
            )}
          </section>

          {order.note ? (
            <section className="card p-5 sm:px-6" aria-labelledby="order-note">
              <h2 id="order-note" className="section-title">Order note</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{order.note}</p>
            </section>
          ) : null}

          <section className="card p-5" aria-labelledby="order-summary">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="order-summary" className="section-title">Order summary</h2>
              <StatusBadge kind="payment" value={order.paymentStatus} />
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              {priceRows.map((row) => (
                <div key={row.label} className="flex justify-between gap-4">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="text-right font-medium text-ink tabular-nums">{row.value}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t border-line/70 pt-3 lg:rounded-xl lg:border-t-0 lg:bg-mint/35 lg:px-4 lg:py-3">
                <dt className="font-semibold text-ink">Order total</dt>
                <dd className="text-xl font-semibold text-forest tabular-nums">{currency(order.total)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">{paymentMethods[order.paymentMethod] ?? order.paymentMethod}</p>
            {canRecordPayment ? (
              <button type="button" onClick={() => void recordPayment()} disabled={busy !== null}
                className="btn-primary mt-4 w-full print:hidden">
                <Banknote className="size-4" /> {busy === "payment" ? "Recording…" : "Record payment"}
              </button>
            ) : null}
          </section>

      </>}>
        <details open className="card p-4">
          <summary className="cursor-pointer font-semibold">About this order</summary>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-3"><dt className="text-muted">Placed</dt><dd className="text-right font-medium text-ink">{formatDateTime(order.createdAt)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Channel</dt><dd className="text-right font-medium capitalize text-ink">{order.channel}</dd></div>
              {order.courierPartner && <div className="flex justify-between gap-3">
                <dt className="text-muted">Courier</dt><dd className="text-right font-medium text-ink">{order.courierPartner}</dd>
              </div>}
              {warehouses.length ? (
                <div className="flex justify-between gap-3"><dt className="text-muted">Warehouse</dt><dd className="text-right font-medium text-ink">{warehouses.join(", ")}</dd></div>
              ) : null}
            </dl>
        </details>
          <section className="card p-5" aria-labelledby="order-customer">
            <h2 id="order-customer" className="section-title">Customer and address</h2>
            <div className="mt-4 flex items-center gap-3">
              <Avatar initials={order.customerInitials} name={order.customerName} />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-ink">{order.customerName}</p>
                {customer?.company ? <p className="text-xs text-muted">{customer.company}</p> : null}
              </div>
            </div>
            <div className="mt-4 flex items-start gap-2 border-t border-line/70 pt-3 text-xs leading-relaxed text-muted">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                {customer?.address.line1 ? <p>{customer.address.line1}</p> : null}
                <p>{cityLine}</p>
                {customer?.address.country ? <p>{customer.address.country}</p> : null}
                {customer?.phone ? <p className="mt-2 break-words">{customer.phone}</p> : null}
                {customer?.email ? <p className="break-all">{customer.email}</p> : null}
              </div>
            </div>
            <Link href={"/customers/" + order.customerId} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline print:hidden">
              View customer <ArrowRight className="size-3.5" />
            </Link>
          </section>

      </OrderWorkspace>
      {hasAdminAccess(user?.role) && order.status === "packed" &&
        (courierPanel?.id === id ? courierPanel.open : !order.courierPartner) && (
          <CourierDrawer key={`courier-${id}`} order={order} onClose={() => setCourierPanel({ id, open: false })} />
        )}
    </>
  );
}
