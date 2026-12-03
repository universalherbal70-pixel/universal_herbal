"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  CalendarDays,
  Download,
  IndianRupee,
  Plus,
  Receipt,
  Search,
  Truck,
  Wallet,
} from "lucide-react";
import type { OrderStatus } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { orderStatuses } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import type { OrderDraft } from "@/lib/crm-store-types";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NewOrderModal } from "@/components/orders/new-order-modal";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";
import { useToast } from "@/components/ui/toast";
import { downloadCsv } from "@/lib/utils";
import { latestOrders } from "@/lib/orders";

const statusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function OrdersPageContent() {
  const { state, user, orderDraft, setOrderDraft } = useCrm();
  const isAdmin = user?.role === "admin";
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const limitParam = Number(searchParams.get("limit"));
  const overviewLimit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(Math.floor(limitParam), 100) : null;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | OrderStatus>("all");
  const [payment, setPayment] = useState("all");
  const [draft, setDraft] = useState<{ customerId?: string; saved?: OrderDraft } | null>(null);
  const openOrder = () => setDraft(orderDraft ? { saved: orderDraft } : {});

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      // The query string is an external navigation intent; open once, then tidy the URL.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft({
        customerId: searchParams.get("customerId") || undefined,
        saved: searchParams.get("resume") === "1" ? orderDraft ?? undefined : undefined,
      });
      const params = new URLSearchParams(searchParams.toString());
      params.delete("new");
      params.delete("customerId");
      params.delete("resume");
      const query = params.toString();
      router.replace(query ? `/orders?${query}` : "/orders");
    }
  }, [orderDraft, router, searchParams]);

  const baseOrders = useMemo(
    () => (overviewLimit ? latestOrders(state.orders, overviewLimit) : state.orders),
    [state.orders, overviewLimit],
  );

  const orders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return baseOrders
      .filter((order) => {
        const matchesSearch =
          !term ||
          `${order.number} ${order.customerName} ${order.city} ${order.items
            .map((item) => item.name)
            .join(" ")}`
            .toLowerCase()
            .includes(term);
        const matchesStatus = status === "all" || order.status === status;
        const matchesPayment = payment === "all" || order.paymentStatus === payment;
        return matchesSearch && matchesStatus && matchesPayment;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [baseOrders, search, status, payment]);

  const stats = useMemo(() => {
    const revenue = baseOrders
      .filter((order) => order.status !== "cancelled")
      .reduce((sum, order) => sum + order.total, 0);
    const awaiting = baseOrders.filter((order) =>
      ["pending", "partial", "overdue"].includes(order.paymentStatus),
    );
    const awaitingValue = awaiting.reduce((sum, order) => sum + order.total, 0);
    const inTransit = baseOrders.filter((order) => ["packed", "shipped"].includes(order.status)).length;
    return {
      total: baseOrders.length,
      revenue,
      awaiting: awaiting.length,
      awaitingValue,
      inTransit,
    };
  }, [baseOrders]);

  const inTransitOrders = baseOrders.filter((order) => ["packed", "shipped"].includes(order.status));
  const firstInTransit = inTransitOrders[0];
  const codOverdue = baseOrders.filter(
    (order) => order.paymentMethod === "cod" && order.paymentStatus === "overdue",
  ).length;

  const exportCsv = () => {
    const header = ["Order", "Customer", "Status", "Payment", "Method", "Items", "Total", "Created"];
    const rows = orders.map((order) => [
      order.number,
      order.customerName,
      order.status,
      order.paymentStatus,
      order.paymentMethod,
      order.items.length,
      order.total,
      order.createdAt,
    ]);
    downloadCsv("universal-herbal-orders.csv", header, rows);
    toast({ title: "Orders exported", description: `${orders.length} records saved as CSV.` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Commerce"
        title="Orders"
        description="Every parcel is a small promise. Track it from the shelf to the doorstep."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary hidden sm:inline-flex">
              <Download className="size-3.5" /> Export
            </button>
            <button type="button" onClick={openOrder} className="btn-primary">
              <Plus className="size-3.5" /> {orderDraft ? "Resume order" : "New order"}
            </button>
          </>
        }
      />

      {overviewLimit !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 bg-mint/25 px-4 py-2.5 text-[11px] text-forest">
          <span>
            Showing the latest <span className="font-bold text-ink">{baseOrders.length}</span> orders from Overview.
          </span>
          <Link href="/orders" className="font-bold text-forest hover:underline">
            View all {state.orders.length} orders →
          </Link>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          {
            label: "Total orders",
            value: String(stats.total),
            hint: "Across all channels",
            icon: <Receipt className="size-4" />,
            accent: "#2f7a54",
          },
          {
            label: "Order value",
            value: baseOrders.length > 0 ? currency(stats.revenue, true) : "—",
            hint: "Excluding cancellations",
            icon: <IndianRupee className="size-4" />,
            accent: "#4e7a8a",
          },
          {
            label: "Awaiting payment",
            value: stats.awaiting > 0 ? currency(stats.awaitingValue, true) : "—",
            hint: `${stats.awaiting} orders to collect`,
            icon: <Wallet className="size-4" />,
            accent: "#b06a7a",
          },
          {
            label: "In transit",
            value: String(stats.inTransit),
            hint: "Packed or shipped",
            icon: <Truck className="size-4" />,
            accent: "#c9a24b",
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: `${stat.accent}18`, color: stat.accent }}
              >
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[25px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            items={[
              { id: "all", label: "All", count: baseOrders.length },
              ...orderStatuses.map((item) => ({
                id: item,
                label: statusLabels[item],
                count: baseOrders.filter((order) => order.status === item).length,
              })),
            ]}
            value={status}
            onChange={(value) => setStatus(value as typeof status)}
            layoutId="orders-status-tabs"
            className="max-w-full"
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-[248px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search order, customer or product…"
                className="input pl-9 text-[12px]"
              />
            </div>
            <select
              value={payment}
              onChange={(event) => setPayment(event.target.value)}
              className="select w-auto py-2 text-[11.5px]"
            >
              <option value="all">All payments</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="partial">Partial</option>
              <option value="overdue">Overdue</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 text-[10.5px] text-muted">
          <span>
            Showing <span className="font-bold text-ink">{orders.length}</span> of {baseOrders.length} orders
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <CalendarDays className="size-3" /> Newest first
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No orders in this view"
              description="Try another status or search — or place a fresh order."
              action={
                <button type="button" onClick={openOrder} className="btn-primary">
                  <Plus className="size-3.5" /> {orderDraft ? "Resume order" : "New order"}
                </button>
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className={isAdmin ? "data-table min-w-[900px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3" : "data-table min-w-[900px]"}>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th>Channel</th>
                    <th>Expected</th>
                    <th className="text-right">Total</th>
                    {isAdmin ? <th>Actions</th> : null}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className={isAdmin ? "whitespace-nowrap" : undefined}>
                        <Link href={`/orders/${order.id}`} className="font-bold text-ink hover:text-emerald">
                          {order.number}
                        </Link>
                        <p className="mt-0.5 text-[10px] text-muted">{formatDate(order.createdAt)}</p>
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="flex items-center gap-2.5">
                          <Avatar
                            initials={order.customerInitials}
                            name={order.customerName}
                            accent="#2f7a54"
                            size="sm"
                          />
                          <span className="min-w-0">
                            <span className="block max-w-[170px] truncate text-[12px] font-semibold text-ink">
                              {order.customerName}
                            </span>
                            <span className="block text-[10px] text-muted">{order.city}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className="text-[11.5px] font-semibold text-ink tabular">{order.items.length}</span>
                        <p className="max-w-[170px] truncate text-[10px] text-muted">
                          {order.items.map((item) => item.name).join(", ")}
                        </p>
                      </td>
                      <td>
                        <StatusBadge kind="order" value={order.status} />
                      </td>
                      <td>
                        <StatusBadge kind="payment" value={order.paymentStatus} />
                      </td>
                      <td className="text-[11px] capitalize">{order.channel}</td>
                      <td className="text-[11px] text-muted">{formatDate(order.expectedAt)}</td>
                      <td className="text-right font-bold text-ink tabular">{currency(order.total)}</td>
                      {isAdmin ? <td className="w-px"><AdminOrderActions order={order} compact /></td> : null}
                      <td>
                        <Link href={`/orders/${order.id}`} className="icon-btn size-7" aria-label={`Open ${order.number}`}>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 p-3 md:hidden">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-line/70 bg-surface p-3.5"
                >
                  <Link href={`/orders/${order.id}`} className="block">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-ink">{order.number}</p>
                      <p className="mt-0.5 truncate text-[10.5px] text-muted">
                        {order.customerName} · {order.city}
                      </p>
                    </div>
                    <span className="text-[13px] font-bold text-ink tabular">{currency(order.total)}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <StatusBadge kind="order" value={order.status} />
                    <StatusBadge kind="payment" value={order.paymentStatus} />
                    <span className="ml-auto text-[9.5px] text-muted">{formatDate(order.createdAt)}</span>
                  </div>
                  </Link>
                  {isAdmin ? <div className="mt-3 border-t border-line/70 pt-3"><AdminOrderActions order={order} /></div> : null}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <div className="grid gap-3.5 md:grid-cols-2">
        <div className="card flex items-start gap-3 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft/60 text-amber-700">
            <Truck className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {stats.inTransit > 0
                ? `${stats.inTransit} ${stats.inTransit === 1 ? "parcel is" : "parcels are"} in transit`
                : "No parcels in transit"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {firstInTransit
                ? `${firstInTransit.number} for ${firstInTransit.customerName} is ${firstInTransit.status}. Review dispatch before the next pickup.`
                : "Packed and shipped orders will appear here as the workspace updates."}
            </p>
          </div>
        </div>
        <div className="card flex items-start gap-3 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose/10 text-rose">
            <Wallet className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {stats.awaiting > 0
                ? `${stats.awaiting} payments still open`
                : "No payments are still open"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {stats.awaiting > 0
                ? `${currency(stats.awaitingValue)} is awaiting collection. ${codOverdue > 0 ? `${codOverdue} COD ${codOverdue === 1 ? "order has" : "orders have"} crossed the due date.` : "No COD orders are past due."}`
                : "Outstanding payment balances will appear here when orders are recorded."}
            </p>
            <Link href="/payments" className="mt-2 inline-block text-[11px] font-bold text-forest hover:underline">
              Open payments →
            </Link>
          </div>
        </div>
      </div>

      {draft ? (
        <NewOrderModal
          key={draft.saved ? "resumed" : draft.customerId ?? "new"}
          open initialCustomerId={draft.customerId} initialDraft={draft.saved}
          onBrowseProducts={(nextDraft) => {
            setOrderDraft(nextDraft);
            setDraft(null);
            router.push("/products?orderDraft=1");
          }}
          onClose={() => { setDraft(null); setOrderDraft(null); }}
        />
      ) : null}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[12px] text-muted">Loading orders…</div>}>
      <OrdersPageContent />
    </Suspense>
  );
}
