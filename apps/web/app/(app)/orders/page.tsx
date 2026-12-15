"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  FlaskConical,
  IndianRupee,
  Plus,
  Truck,
  Wallet,
} from "lucide-react";
import type { Order } from "@herbal/types";
import { currency, formatDate, orderStatusLabels } from "@herbal/shared";
import { orderStatuses } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import type { OrderDraft } from "@/lib/crm-store-types";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NewOrderModal } from "@/components/orders/new-order-modal";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";
import { CourierDrawer } from "@/components/orders/courier-drawer";
import { useToast } from "@/components/ui/toast";
import { downloadCsv } from "@/lib/utils";
import {
  latestOrders, orderCatalogue, orderCatalogues, orderChemicalIdentifiers, orderIsAwaitingDispatch, orderMatchesTab,
  salesOrdersHref, type SalesOrderTab,
} from "@/lib/orders";

const salesOrderTabs: { id: SalesOrderTab; label: string }[] = [
  { id: "all", label: "All" },
  ...orderStatuses.map((id) => ({ id, label: orderStatusLabels[id] })),
];

function OrdersPageContent() {
  const { state, user, hydrated, orderDraft, setOrderDraft } = useCrm();
  const isAdmin = user?.role === "admin";
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const limitParam = Number(searchParams.get("limit"));
  const overviewLimit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(Math.floor(limitParam), 100) : null;
  const requestedTab = searchParams.get("tab");
  const status = requestedTab === "dispatch" ? "packed" : salesOrderTabs.find(({ id }) => id === requestedTab)?.id ?? "all";
  const [searchFilter, setSearchFilter] = useState({ tab: status, value: "" });
  const search = searchFilter.tab === status ? searchFilter.value : "";
  const setSearch = (value: string) => setSearchFilter({ tab: status, value });
  const [payment, setPayment] = useState("all");
  const [catalogue, setCatalogue] = useState("all");
  const products = useMemo(() => new Map(state.products.map((product) => [product.id, product])), [state.products]);
  const [draft, setDraft] = useState<{ customerId?: string; saved?: OrderDraft } | null>(null);
  const [courierOrderId, setCourierOrderId] = useState("");
  const courierOrder = state.orders.find((order) => order.id === courierOrderId && order.status === "packed");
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
      params.delete("search");
      const query = params.toString();
      router.replace(query ? `/orders?${query}` : "/orders");
    } else if (searchParams.has("search")) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("search");
      window.history.replaceState(null, "", params.size ? `/orders?${params}` : "/orders");
    }
  }, [orderDraft, router, searchParams]);

  const baseOrders = useMemo(
    () => (overviewLimit ? latestOrders(state.orders, overviewLimit) : state.orders),
    [state.orders, overviewLimit],
  );

  const orders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return baseOrders
      .map((order) => ({ ...order, catalogue: orderCatalogue(order, products) }))
      .filter((order) => {
        if (catalogue !== "all" && catalogue !== order.catalogue) return false;
        const matchesSearch =
          !term ||
          `${order.number} ${order.customerName} ${order.city} ${order.courierPartner ?? ""} ${order.items
            .map((item) => {
              const product = products.get(item.productId);
              return [item.name, item.sku, product?.chemicalName, orderChemicalIdentifiers(product)].filter(Boolean).join(" ");
            })
            .join(" ")}`
            .toLowerCase()
            .includes(term);
        const matchesStatus = orderMatchesTab(order, status);
        const matchesPayment = payment === "all" || order.paymentStatus === payment;
        return matchesSearch && matchesStatus && matchesPayment;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [baseOrders, search, status, payment, catalogue, products]);
  const pagination = usePagination(orders, JSON.stringify([search, status, payment, catalogue, overviewLimit]));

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

  function openDispatched() {
    setSearchFilter({ tab: "shipped", value: "" });
    window.history.pushState(null, "", salesOrdersHref("shipped"));
  }

  function orderActions(order: Order, compact = false) {
    return <AdminOrderActions order={order} compact={compact}
      onAssignCourier={() => setCourierOrderId(order.id)} onDispatched={openDispatched} />;
  }

  function orderStatus(order: Order) {
    return <>
      {orderIsAwaitingDispatch(order) ? <span className="chip bg-gold-soft text-amber-900">Ready for dispatch</span>
        : <StatusBadge kind="order" value={order.status} />}
      {order.courierPartner && <span className="text-xs text-muted">{order.courierPartner}</span>}
    </>;
  }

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
    downloadCsv("chemical-sample-orders.csv", header, rows);
    toast({ title: "Orders exported", description: `${orders.length} records saved as CSV.` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inventory / Orders"
        title="Sales Orders"
        description="Track chemical sample orders, dispatches, and payments."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary hidden sm:inline-flex">
              <Download className="size-3.5" /> Export
            </button>
            <button type="button" onClick={openOrder} className="btn-primary" disabled={!hydrated || !user}>
              <Plus className="size-3.5" /> {orderDraft ? "Resume order" : "New Sales Order"}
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

      <dl className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Total orders", value: String(stats.total), hint: "All catalogue types", icon: FlaskConical, color: "bg-mint text-forest" },
          { label: "Order value", value: currency(stats.revenue, true), hint: "Excluding cancellations", icon: IndianRupee, color: "bg-sky/15 text-sky" },
          { label: "Awaiting payment", value: currency(stats.awaitingValue, true), hint: `${stats.awaiting} orders to collect`, icon: Wallet, color: "bg-clay/10 text-clay" },
          { label: "In transit", value: String(stats.inTransit), hint: "Packed or dispatched", icon: Truck, color: "bg-gold-soft text-forest" },
        ].map(({ label, value, hint, icon: Icon, color }) => (
          <div key={label} className="card min-w-0 p-4 sm:p-5">
            <dt className="flex items-center justify-between gap-2">
              <span className="eyebrow">{label}</span>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full ${color}`}><Icon aria-hidden="true" className="size-4" /></span>
            </dt>
            <dd className="display mt-2 break-words text-[25px] leading-none text-ink tabular">{hydrated ? value : "?"}</dd>
            <dd className="mt-1.5 text-[10.5px] text-muted">{hint}</dd>
          </div>
        ))}
      </dl>

      <section className="card overflow-hidden" aria-label="Sales order list">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters
            search={search}
            onSearch={setSearch}
            label="Search sales orders"
            placeholder="Search order, customer, product or courier…"
          >
            <select aria-label="Order catalogue" value={catalogue} onChange={(event) => setCatalogue(event.target.value)} className="select w-auto py-2 text-[11.5px]">
              <option value="all">All catalogue types</option>
              {Object.entries(orderCatalogues).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select
              aria-label="Payment status"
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
          </SearchFilters>
          <Tabs
            items={salesOrderTabs.map((tab) => ({
              ...tab, count: baseOrders.filter((order) => orderMatchesTab(order, tab.id)).length,
            }))}
            value={status}
            onChange={(value) => {
              if (value === status) return;
              const params = new URLSearchParams(searchParams.toString());
              if (value === "all") params.delete("tab");
              else params.set("tab", value);
              params.delete("search");
              setSearch("");
              window.history.pushState(null, "", params.size ? `/orders?${params}` : "/orders");
            }}
            layoutId="orders-status-tabs"
            className="max-w-full"
          />
        </div>

        {!hydrated ? (
          <p role="status" className="p-4 text-sm text-muted">Loading orders...</p>
        ) : orders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No orders in this view"
              description="Try another status or search, or place a fresh order."
              action={
                <button type="button" onClick={openOrder} className="btn-primary">
                  <Plus className="size-3.5" /> {orderDraft ? "Resume order" : "New Sales Order"}
                </button>
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className={isAdmin ? "data-table min-w-[800px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3" : "data-table min-w-[800px]"}>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Order items</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th>Expected</th>
                    <th className="text-right">Total</th>
                    {isAdmin ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {pagination.items.map((order) => (
                    <tr key={order.id}>
                      <td className={isAdmin ? "whitespace-nowrap" : undefined}>
                        <Link href={`/orders/${order.id}`} className="font-bold text-ink hover:text-emerald">
                          {order.number}
                        </Link>
                        <p className="mt-0.5 text-[10px] text-muted">{formatDate(order.createdAt)}</p>
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="group flex items-center gap-2">
                          <Avatar initials={order.customerInitials} name={order.customerName} size="sm" />
                          <span className="min-w-0">
                            <span className="block max-w-[170px] truncate text-[12px] font-semibold text-emerald group-hover:underline">{order.customerName}</span>
                            <span className="block text-[10px] text-muted">{order.city}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className={`chip ${order.catalogue === "chemical" ? "bg-mint text-forest ring-emerald/20" : "bg-paper-deep text-ink-soft ring-line"}`}>{orderCatalogues[order.catalogue]}</span>
                        <p className="mt-1 max-w-52 truncate text-xs text-ink-soft" title={order.items.map((item) => item.name).join(", ")}>
                          {order.items[0]?.name ?? "No items"}{order.items.length > 1 && ` +${order.items.length - 1}`}
                        </p>
                        {order.items[0] && <p className="mt-0.5 max-w-52 truncate text-[10px] text-muted">{orderChemicalIdentifiers(products.get(order.items[0].productId)) || order.items[0].sku}</p>}
                      </td>
                      <td><div className="flex flex-col items-start gap-1">{orderStatus(order)}</div></td>
                      <td>
                        <StatusBadge kind="payment" value={order.paymentStatus} />
                      </td>
                      <td className="text-[11px] text-muted">{formatDate(order.expectedAt)}</td>
                      <td className="text-right font-bold text-ink tabular">{currency(order.total)}</td>
                      {isAdmin ? <td className="w-px">{orderActions(order, true)}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 p-3 md:hidden">
              {pagination.items.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-line/70 bg-surface p-3.5"
                >
                  <Link href={`/orders/${order.id}`} className="block">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-ink">{order.number}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Avatar initials={order.customerInitials} name={order.customerName} size="xs" />
                        <p className="truncate text-[10.5px] text-muted">
                          <span className="font-semibold text-emerald">{order.customerName}</span> · {order.city}
                        </p>
                      </div>
                    </div>
                    <span className="text-[13px] font-bold text-ink tabular">{currency(order.total)}</span>
                  </div>
                  {order.items[0] && <p className="mt-2 truncate text-xs text-ink-soft">{order.items[0].name}{order.items.length > 1 && ` +${order.items.length - 1}`}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="chip bg-paper-deep text-ink-soft ring-line">{orderCatalogues[order.catalogue]}</span>
                    {orderStatus(order)}
                    <StatusBadge kind="payment" value={order.paymentStatus} />
                    <span className="ml-auto text-[9.5px] text-muted">{formatDate(order.createdAt)}</span>
                  </div>
                  </Link>
                  {isAdmin ? <div className="mt-3 border-t border-line/70 pt-3">{orderActions(order)}</div> : null}
                </div>
              ))}
            </div>
          </>
        )}
        {hydrated && <Pagination
          label="Order pages"
          {...pagination}
          summary={pagination.total > 0
            ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching orders</>
            : "0 matching orders"}
        />}
      </section>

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
          onCreated={(order) => { if (isAdmin && order.status === "packed") setCourierOrderId(order.id); }}
        />
      ) : null}
      {isAdmin && courierOrder && <CourierDrawer key={courierOrder.id} order={courierOrder}
        onClose={() => setCourierOrderId("")} onAssigned={openDispatched} />}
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
