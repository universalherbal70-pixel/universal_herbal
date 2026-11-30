"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Banknote,
  CalendarDays,
  Check,
  CircleDot,
  CreditCard,
  MapPin,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  Truck,
  Wallet,
} from "lucide-react";
import type { OrderStatus } from "@herbal/types";
import { currency, formatDate, formatDateTime } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

const pipeline: OrderStatus[] = ["pending", "confirmed", "packed", "shipped", "delivered"];

const statusCopy: Record<OrderStatus, string> = {
  pending: "Order received and waiting to be confirmed.",
  confirmed: "Confirmed and sent to the packing bench.",
  packed: "Packed with care, waiting for the courier.",
  shipped: "On its way to the customer.",
  delivered: "Delivered and signed for. A little ritual complete.",
  cancelled: "This order was cancelled.",
};

const methodLabels: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  "bank-transfer": "Bank transfer",
  cash: "Cash",
  cod: "Cash on delivery",
};

interface OrderDetailProps {
  id: string;
}

export function OrderDetail({ id }: OrderDetailProps) {
  const { state, updateOrderStatus, markOrderPaid } = useCrm();
  const { toast } = useToast();
  const reduced = useReducedMotion();

  const order = state.orders.find((item) => item.id === id);
  const customer = order ? state.customers.find((item) => item.id === order.customerId) : undefined;
  const orderWarehouse = order
    ? Array.from(
        new Set(
          order.items
            .map((item) => state.products.find((product) => product.id === item.productId)?.warehouse)
            .filter((warehouse): warehouse is string => Boolean(warehouse)),
        ),
      ).join(", ") || "—"
    : "—";

  if (!order) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="Orders" title="Order not found" description="This order may have been removed, or the link is out of date." />
        <EmptyState
          title="We could not find that order"
          description="Return to the order list to find what you are looking for."
          action={
            <Link href="/orders" className="btn-primary">
              <ArrowLeft className="size-3.5" /> Back to orders
            </Link>
          }
        />
      </div>
    );
  }

  const currentIndex = pipeline.indexOf(order.status);
  const nextStatus = order.status === "cancelled" ? undefined : pipeline[currentIndex + 1];
  const isDelivered = order.status === "delivered";
  const isPaid = order.paymentStatus === "paid";
  const dueDate = new Date(new Date(order.createdAt).getTime() + 15 * 86400000).toISOString();
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  const advance = () => {
    if (!nextStatus) return;
    updateOrderStatus(order.id, nextStatus);
    toast({
      title: `Order ${nextStatus}`,
      description: `${order.number} moved to ${nextStatus}.`,
    });
  };

  return (
    <div className="space-y-5">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted transition hover:text-forest"
      >
        <ArrowLeft className="size-3.5" /> All orders
      </Link>

      <PageHeader
        eyebrow={`Order ${order.number}`}
        title={order.customerName}
        description={`${itemCount} items · placed ${formatDate(order.createdAt)} · ${order.city}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                window.print();
                toast({ title: "Invoice ready", description: `Invoice for ${order.number} opened for printing.`, tone: "info" });
              }}
              className="btn-secondary"
            >
              <Printer className="size-3.5" /> Invoice
            </button>
            {!isPaid ? (
              <button
                type="button"
                onClick={() => {
                  markOrderPaid(order.id);
                  toast({ title: "Payment recorded", description: `${order.number} is now marked as paid.` });
                }}
                className="btn-primary"
              >
                <Banknote className="size-3.5" /> Mark paid
              </button>
            ) : nextStatus ? (
              <button type="button" onClick={advance} className="btn-primary">
                <Truck className="size-3.5" /> Mark {nextStatus}
              </button>
            ) : (
              <span className="btn-secondary pointer-events-none text-emerald">
                <BadgeCheck className="size-3.5" /> Delivered
              </span>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge kind="order" value={order.status} />
        <StatusBadge kind="payment" value={order.paymentStatus} />
        <span className="chip bg-paper text-muted ring-line">
          <CircleDot className="size-3" /> {methodLabels[order.paymentMethod] ?? order.paymentMethod}
        </span>
        <span className="chip bg-paper text-muted ring-line capitalize">
          <Receipt className="size-3" /> {order.channel} order
        </span>
      </div>

      <section className="grid gap-3.5 xl:grid-cols-12">
        <div className="space-y-3.5 xl:col-span-8">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Journey</p>
                <h2 className="section-title mt-1">{statusCopy[order.status]}</h2>
              </div>
              {nextStatus ? (
                <button type="button" onClick={advance} className="btn-secondary hidden text-[11px] sm:inline-flex">
                  Next: {nextStatus} <ArrowRight className="size-3" />
                </button>
              ) : null}
            </div>

            {order.status === "cancelled" ? (
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-rose/10 p-3 text-rose">
                <RotateCcw className="size-4" />
                <p className="text-[11.5px] font-semibold">This order was cancelled and any payment refunded.</p>
              </div>
            ) : (
              <ol className="mt-5 grid grid-cols-5 gap-1">
                {pipeline.map((step, index) => {
                  const done = index <= currentIndex;
                  return (
                    <li key={step} className="relative">
                      <div className="flex items-center">
                        <motion.span
                          initial={reduced ? undefined : { scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: index * 0.06, duration: 0.3 }}
                          className={cn(
                            "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold",
                            done
                              ? "border-emerald bg-emerald text-cream"
                              : "border-line bg-surface text-muted",
                          )}
                        >
                          {done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                        </motion.span>
                        {index < pipeline.length - 1 ? (
                          <span
                            className={cn(
                              "h-0.5 flex-1",
                              index < currentIndex ? "bg-emerald" : "bg-line",
                            )}
                          />
                        ) : null}
                      </div>
                      <p
                        className={cn(
                          "mt-2 text-[9.5px] font-bold capitalize leading-tight",
                          done ? "text-forest" : "text-muted",
                        )}
                      >
                        {step}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line/70 px-5 py-4">
              <div>
                <p className="eyebrow">Items</p>
                <h2 className="section-title mt-1">{itemCount} units in this parcel</h2>
              </div>
              <span className="chip bg-mint/50 text-forest ring-emerald/10">
                <Package className="size-3" /> {order.items.length} SKUs
              </span>
            </div>
            <div className="divide-y divide-line/60">
              {order.items.map((item) => (
                <div key={item.productId} className="flex items-center gap-3 px-5 py-3.5">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold text-white/90"
                    style={{
                      background: `linear-gradient(140deg, ${item.accent[0]}, ${item.accent[1]})`,
                    }}
                  >
                    {item.name.slice(0, 2)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">{item.name}</p>
                    <p className="text-[10.5px] text-muted">
                      {item.sku} · {currency(item.unitPrice)} each
                    </p>
                  </div>
                  <span className="text-[11px] text-muted tabular">× {item.quantity}</span>
                  <span className="w-20 text-right text-[12.5px] font-bold text-ink tabular">
                    {currency(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-line/70 bg-paper/40 px-5 py-4">
              <dl className="ml-auto max-w-[280px] space-y-1.5 text-[11.5px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="font-semibold text-ink-soft tabular">{currency(order.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Tax (5%)</dt>
                  <dd className="font-semibold text-ink-soft tabular">{currency(order.tax)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Shipping</dt>
                  <dd className="font-semibold text-ink-soft tabular">
                    {order.shipping === 0 ? "Free" : currency(order.shipping)}
                  </dd>
                </div>
                {order.discount > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-muted">Discount</dt>
                    <dd className="font-semibold text-clay tabular">-{currency(order.discount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-line/70 pt-2 text-[14px] font-bold text-ink">
                  <dt>Total</dt>
                  <dd className="tabular">{currency(order.total)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {order.note ? (
            <div className="card flex items-start gap-3 p-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold-soft/60 text-amber-700">
                <Receipt className="size-4" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Order note</p>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{order.note}</p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-3.5 xl:col-span-4">
          <div className="card p-5">
            <p className="eyebrow">Customer</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar
                initials={order.customerInitials}
                name={order.customerName}
                accent={customer?.accent ?? "#2f7a54"}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-ink">{order.customerName}</p>
                <p className="truncate text-[10.5px] text-muted">{customer?.company ?? "Individual customer"}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-[11.5px]">
              <p className="flex items-center gap-2 text-ink-soft">
                <MapPin className="size-3.5 text-muted" /> {order.city}
                {customer?.state ? `, ${customer.state}` : ""}
              </p>
              {customer ? (
                <p className="text-muted">
                  {customer.phone} · {customer.email}
                </p>
              ) : null}
            </div>
            {customer ? (
              <Link href={`/customers/${customer.id}`} className="btn-secondary mt-4 w-full text-[11px]">
                View customer <ArrowRight className="size-3" />
              </Link>
            ) : null}
          </div>

          <div className={cn("card p-5", isPaid ? "bg-mint/20" : "bg-gold-soft/20")}>
            <div className="flex items-center justify-between">
              <p className="eyebrow">Payment</p>
              <StatusBadge kind="payment" value={order.paymentStatus} />
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-[10.5px] text-muted">{methodLabels[order.paymentMethod]}</p>
                <p className="display mt-0.5 text-[26px] leading-none text-ink tabular">
                  {currency(order.total)}
                </p>
              </div>
              <span
                className={cn(
                  "flex size-9 items-center justify-center rounded-xl",
                  isPaid ? "bg-emerald/10 text-emerald" : "bg-amber-600/10 text-amber-700",
                )}
              >
                {order.paymentMethod === "card" ? (
                  <CreditCard className="size-4" />
                ) : order.paymentMethod === "bank-transfer" ? (
                  <Banknote className="size-4" />
                ) : (
                  <Wallet className="size-4" />
                )}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line/60 pt-2.5 text-[10.5px]">
              <span className="text-muted">{isPaid ? "Settled" : "Due by"}</span>
              <span className="font-bold text-ink">{isPaid ? formatDate(order.createdAt) : formatDate(dueDate)}</span>
            </div>
            {!isPaid ? (
              <button
                type="button"
                onClick={() => {
                  markOrderPaid(order.id);
                  toast({ title: "Payment recorded", description: `${order.number} is now marked as paid.` });
                }}
                className="btn-primary mt-3 w-full text-[11.5px]"
              >
                <Banknote className="size-3.5" /> Record payment
              </button>
            ) : null}
          </div>

          <div className="card p-5">
            <p className="eyebrow">Logistics</p>
            <dl className="mt-3 space-y-2.5 text-[11.5px]">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-muted">
                  <CalendarDays className="size-3.5" /> Placed
                </dt>
                <dd className="font-semibold text-ink-soft">{formatDateTime(order.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-muted">
                  <Truck className="size-3.5" /> Expected
                </dt>
                <dd className="font-semibold text-ink-soft">{formatDate(order.expectedAt)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-muted">
                  <Receipt className="size-3.5" /> Channel
                </dt>
                <dd className="font-semibold capitalize text-ink-soft">{order.channel}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-muted">
                  <Package className="size-3.5" /> Warehouse
                </dt>
                <dd className="font-semibold text-ink-soft">{orderWarehouse}</dd>
              </div>
            </dl>
            {!isDelivered && order.status !== "cancelled" ? (
              <div className="mt-3 rounded-xl bg-paper/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Dispatch note</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                  Check the packing instructions recorded for this order before dispatch.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
