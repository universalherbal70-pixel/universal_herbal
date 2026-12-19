"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Banknote, Check, FileText, FlaskConical, MapPin, Truck } from "lucide-react";
import { isChemicalCategory } from "@herbal/types";
import type { Order, OrderStatus, PaymentMethod } from "@herbal/types";
import { currency, formatDate, formatDateTime, orderStatusLabels } from "@herbal/shared";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { getOrder } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { orderCatalogue, orderCatalogues, orderChemicalIdentifiers, salesOrdersHref } from "@/lib/orders";
import { cn } from "@/lib/utils";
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
  const chemicalItems = order.items.flatMap((item) => {
    const product = products.get(item.productId);
    return product && isChemicalCategory(product.category)
      ? [{ item, identifiers: orderChemicalIdentifiers(product) }]
      : [];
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
        if (status === "packed") setCourierPanel({ id, open: true });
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

  return (
    <div className="space-y-5">
      <Link href="/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest print:hidden">
        <ArrowLeft className="size-4" /> Sales Orders
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="display break-words text-3xl leading-tight text-ink sm:text-4xl">{order.number}</h1>
            <span className="chip bg-mint text-forest ring-emerald/20">{orderCatalogues[catalogue]}</span>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Placed {formatDate(order.createdAt)} <span aria-hidden="true">·</span> {itemCount} {itemCount === 1 ? "item" : "items"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {(order.status === "shipped" || order.status === "delivered") &&
            <Link href={`/logistics?section=tracking&search=${encodeURIComponent(order.number)}`} className="btn-secondary">
              View in Logistics
            </Link>}
          <Link href={`/orders/${order.id}/invoice`} className="btn-secondary">
            <FileText className="size-4" /> View invoice
          </Link>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-5">
        <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1 lg:space-y-5">
          <section className="card overflow-hidden" aria-labelledby="order-tracking">
            <header className={cn("flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6", isCancelled ? "bg-clay/10" : "bg-mint/40")}>
              <div className="flex items-center gap-3">
                <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", isCancelled ? "bg-clay/10 text-clay" : "bg-forest text-cream")}>
                  {isDelivered ? <Check className="size-5" aria-hidden="true" /> : <Truck className="size-5" aria-hidden="true" />}
                </span>
                <div>
                  <h2 id="order-tracking" className="section-title">
                    {isCancelled ? "Order cancelled" : isDelivered ? "Order delivered" : "Expected " + formatDate(order.expectedAt)}
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {isCancelled ? "Dispatch cancelled." : <><span className="lg:hidden">Delivery status</span><span className="hidden lg:inline">Delivery tracking</span></>}
                  </p>
                </div>
              </div>
              <StatusBadge kind="order" value={order.status} />
            </header>

            {!isCancelled ? (
              <div className="px-5 py-5 sm:px-6">
                <ol aria-label="Delivery progress" className="grid sm:grid-cols-5 lg:grid-cols-1">
                  {deliverySteps.map((step, index) => {
                    const complete = index < currentStep || isDelivered;
                    const current = index === currentStep;
                    return (
                      <li key={step.status} aria-current={current ? "step" : undefined} className="relative flex min-w-0 items-start gap-3 pb-5 last:pb-0 sm:block sm:pb-0 lg:flex lg:items-center lg:pb-3 lg:last:pb-0">
                        {index < deliverySteps.length - 1 ? (
                          <span aria-hidden="true" className={cn("absolute left-3.5 top-7 h-[calc(100%-1.75rem)] w-0.5 -translate-x-1/2 sm:left-7 sm:top-3.5 sm:h-0.5 sm:w-[calc(100%-1.75rem)] sm:translate-x-0 lg:left-3.5 lg:top-7 lg:h-[calc(100%-1.75rem)] lg:w-0.5 lg:-translate-x-1/2", index < currentStep ? "bg-forest" : "bg-line")} />
                        ) : null}
                        <span aria-hidden="true" className={cn("relative flex size-7 shrink-0 items-center justify-center rounded-full border-2",
                          complete ? "border-forest bg-forest text-white" : current ? "border-forest bg-mint text-forest" : "border-line bg-surface text-muted")}>
                          {complete ? <Check className="size-3.5" /> : <span className={cn("size-2 rounded-full", current ? "bg-forest" : "bg-line")} />}
                        </span>
                        <span className={cn("block pt-1 text-xs sm:pt-2 lg:pt-0 lg:text-sm", complete || current ? "font-semibold text-ink" : "text-muted")}>
                          {step.label}
                          {complete ? <span className="sr-only"> complete</span> : null}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {nextStep ? (
                  <div className="mt-5 border-t border-line/70 pt-4 print:hidden">
                    {order.status === "packed" ? <div className="flex flex-wrap items-center gap-2">
                      {user?.role === "admin" && <button type="button" className="btn-primary" onClick={() => setCourierPanel({ id, open: true })}>
                        {order.courierPartner ? "Change courier" : "Assign courier"}
                      </button>}
                      {order.courierPartner ? <Link className="btn-secondary" href={salesOrdersHref("packed")}>Open Packed orders</Link>
                        : user?.role !== "admin" && <p className="text-sm text-muted">Waiting for courier assignment.</p>}
                    </div> : <button type="button" onClick={() => void advance(nextStep.status, nextStep.label)} className="btn-secondary" disabled={busy !== null}>
                      {busy === "delivery" ? "Updating…" : "Mark " + nextStep.label.toLowerCase()} <ArrowRight className="size-3.5" />
                    </button>}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="card overflow-hidden" aria-labelledby="order-items">
            <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-4 sm:px-6">
              <h2 id="order-items" className="section-title">Items ordered</h2>
              <span className="text-xs text-muted">{chemicalItems.length} chemical {chemicalItems.length === 1 ? "line" : "lines"}</span>
            </header>
            {chemicalItems.length ? (
              <ul className="divide-y divide-line/70">
                {chemicalItems.map(({ item, identifiers }, index) => (
                  <li key={item.productId + "-" + index} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 sm:px-6">
                    <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-mint text-emerald sm:size-14">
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
              <p className="px-5 py-4 text-sm text-muted sm:px-6">No chemical samples on this order.</p>
            )}
          </section>

          {order.note ? (
            <section className="card p-5 sm:px-6" aria-labelledby="order-note">
              <h2 id="order-note" className="section-title">Order note</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{order.note}</p>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1 lg:space-y-5" aria-label="Order summary and customer details">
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

          <section className="card p-5" aria-labelledby="order-fulfilment">
            <h2 id="order-fulfilment" className="section-title">Fulfilment</h2>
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
          </section>
        </aside>
      </div>
      {user?.role === "admin" && order.status === "packed" &&
        (courierPanel?.id === id ? courierPanel.open : !order.courierPartner) && (
          <CourierDrawer key={id} order={order} onClose={() => setCourierPanel({ id, open: false })} />
        )}
    </div>
  );
}
