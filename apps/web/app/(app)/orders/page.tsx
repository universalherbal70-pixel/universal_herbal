"use client";
import { hasAdminAccess } from "@herbal/types";
import { useRecordSearch } from "@/lib/use-record-search";
import { ApiOptions, useOptions } from "@/components/ui/api-options";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  FlaskConical,
  IndianRupee,
  Columns3,
  Table2,
  Plus,
  Truck,
  Wallet,
} from "lucide-react";
import type { Order } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { orderStatuses } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { quotesPath, useQuotes } from "@/components/quotes/quotes";
import { OverviewCards } from "@/components/ui/overview-cards";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NewOrderModal } from "@/components/orders/new-order-modal";
import { OrderPipeline } from "@/components/orders/order-pipeline";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";
import { CourierDrawer } from "@/components/orders/courier-drawer";
import { useToast } from "@/components/ui/toast";
import { downloadCsv } from "@/lib/utils";
import {
  latestOrders, orderCatalogue, orderCatalogues, orderChemicalIdentifiers, orderIsAwaitingDispatch, orderMatchesTab,
  salesOrdersHref, type SalesOrderTab,
} from "@/lib/orders";

function OrdersPageContent() {
  const stages = useOptions("orderStatus");
  const salesOrderTabs = useMemo<{ id: SalesOrderTab; label: string }[]>(() => [
    { id: "all", label: "All" },
    ...stages.flatMap(({ value, label }) => {
      const id = orderStatuses.find(status => status === value);
      return id ? [{ id, label }] : [];
    }),
  ], [stages]);
  const { state, user, hydrated, setOrderDraft } = useCrm();
  const isAdmin = hasAdminAccess(user?.role);
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const limitParam = Number(searchParams.get("limit"));
  const overviewLimit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(Math.floor(limitParam), 100) : null;
  const requestedTab = searchParams.get("tab");
  const status = requestedTab === "dispatch" ? "packed"
    : requestedTab === "dispatched" ? "shipped"
    : salesOrderTabs.find(({ id }) => id === requestedTab)?.id ?? "all";
  const [searchFilter, setSearchFilter] = useState({ tab: status, value: "" });
  const search = searchFilter.tab === status ? searchFilter.value : "";
  const setSearch = (value: string) => setSearchFilter({ tab: status, value });
  const [payment, setPayment] = useState("all");
  const [pipeline, setPipeline] = useState(false);
  const [sort, setSort] = useState("newest");
  const [catalogue, setCatalogue] = useState("all");
  const { data: quotations } = useQuotes();
  const quoteNumbers = useMemo(() => new Map(quotations?.rows.map(quote => [quote.id, quote.number])), [quotations]);
  const customers = useMemo(() => new Map(state.customers.map((customer) => [customer.id, customer])), [state.customers]);
  const products = useMemo(() => new Map(state.products.map((product) => [product.id, product])), [state.products]);
  const [draft, setDraft] = useState<{ customerId?: string } | null>(null);
  const [courierOrderId, setCourierOrderId] = useState("");
  const courierOrder = state.orders.find((order) => order.id === courierOrderId && order.status === "packed");
  const openOrder = () => setDraft({});

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      // The query string is an external navigation intent; open once, then tidy the URL.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft({
        customerId: searchParams.get("customerId") || undefined,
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
  }, [router, searchParams]);

  const baseOrders = useMemo(
    () => {
      const linked = state.orders.filter(order => (order.quoteId || order.name) && (pipeline || order.status !== "cancelled"));
      return overviewLimit ? latestOrders(linked, overviewLimit) : linked;
    },
    [state.orders, overviewLimit, pipeline],
  );

  const results = useRecordSearch("orders", baseOrders, overviewLimit ? "" : search, overviewLimit ? {} : { status, paymentStatus: payment });
  const orders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return results
      .filter(order => (order.quoteId || order.name) && (pipeline || order.status !== "cancelled"))
      .map((order) => ({ ...order, customer: customers.get(order.customerId), catalogue: orderCatalogue(order, products) }))
      .filter((order) => {
        if (catalogue !== "all" && catalogue !== order.catalogue) return false;
        const matchesSearch =
          !term ||
          `${order.number} ${order.name ?? ""} ${quoteNumbers.get(order.quoteId ?? "") ?? ""} ${order.customerName} ${order.customer?.company ?? ""} ${order.customer?.email ?? ""} ${order.customer?.phone ?? ""} ${order.city} ${order.courierPartner ?? ""} ${order.items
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
      .sort((a, b) => sort === "amount" ? b.total - a.total : sort === "oldest"
        ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
  }, [results, pipeline, search, status, payment, catalogue, products, customers, quoteNumbers, sort]);
  const pagination = usePagination(orders, JSON.stringify([search, status, payment, catalogue, overviewLimit, sort]));

  const stats = useMemo(() => {
    const revenue = baseOrders
      .filter((order) => order.status !== "cancelled")
      .reduce((sum, order) => sum + order.total, 0);
    const awaiting = baseOrders.filter((order) =>
      order.status !== "cancelled" && ["pending", "partial", "overdue"].includes(order.paymentStatus),
    );
    const awaitingValue = awaiting.reduce((sum, order) => sum + order.total, 0);
    const inTransit = baseOrders.filter((order) => order.status === "shipped").length;
    return {
      total: baseOrders.length,
      revenue,
      awaiting: awaiting.length,
      awaitingValue,
      inTransit,
    };
  }, [baseOrders]);

  function followPipelineMove(stage: Order["status"]) {
    if (status === "all") return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", stage);
    setSearchFilter({ tab: stage, value: search });
    window.history.replaceState(null, "", "/orders?" + params);
  }

  function openDispatched() {
    if (pipeline) return followPipelineMove("shipped");
    setSearchFilter({ tab: "shipped", value: "" });
    window.history.pushState(null, "", salesOrdersHref("shipped"));
  }

  function orderActions(order: Order, compact = false) {
    return <AdminOrderActions order={order} compact={compact}
      onAssignCourier={() => setCourierOrderId(order.id)} onDispatched={openDispatched} />;
  }

  function orderStatus(order: Order) {
    return <>
      {orderIsAwaitingDispatch(order) ? <span className="chip bg-gold-soft text-amber-900">Ready to ship</span>
        : <StatusBadge kind="order" value={order.status} />}
      {order.courierPartner && <span className="text-xs text-muted">{order.courierPartner}</span>}
    </>;
  }

  const exportCsv = () => {
    const header = ["Order", "Quotation", "Company", "Customer", "Status", "Payment", "Method", "Items", "Total", "Created"];
    const rows = orders.map((order) => [
      order.number,
      quoteNumbers.get(order.quoteId ?? ""),
      order.customer?.company ?? "",
      order.customerName,
      order.status,
      order.paymentStatus,
      order.paymentMethod,
      order.items.length,
      order.total,
      order.createdAt,
    ]);
    downloadCsv("sales-orders.csv", header, rows);
    toast({ title: "Orders exported", description: `${orders.length} records saved as CSV.` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inventory / Orders"
        title="Sales Orders"
        description="Track sales orders through packing, shipping and delivery."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary hidden sm:inline-flex">
              <Download className="size-3.5" /> Export
            </button>
            <button type="button" onClick={openOrder} className="btn-primary" disabled={!hydrated || !user}>
              <Plus className="size-3.5" /> New Sales Order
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

      <OverviewCards hydrated={hydrated} items={[
          { label: "Total orders", value: String(stats.total), hint: "All catalogue types", icon: FlaskConical, color: "bg-mint text-forest" },
          { label: "Order value", value: currency(stats.revenue, true), hint: "Excluding cancellations", icon: IndianRupee, color: "bg-sky/15 text-sky" },
          { label: "Awaiting payment", value: currency(stats.awaitingValue, true), hint: `${stats.awaiting} orders to collect`, icon: Wallet, color: "bg-clay/10 text-clay" },
          { label: "In transit", value: String(stats.inTransit), hint: "Shipped, awaiting delivery", icon: Truck, color: "bg-gold-soft text-forest" },
        ]} />

      <section className="card overflow-hidden" aria-label="Sales order list">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters
            search={search}
            onSearch={setSearch}
            label="Search sales orders"
            placeholder="Search order, quotation, company, customer, product or courier…"
          >
            <select aria-label="Order catalogue" value={catalogue} onChange={(event) => setCatalogue(event.target.value)} className="select w-auto py-2 text-[11.5px]">
              <option value="all">All catalogue types</option>
              <ApiOptions group="orderCatalogues" />
            </select>
            <select
              aria-label="Payment status"
              value={payment}
              onChange={(event) => setPayment(event.target.value)}
              className="select w-auto py-2 text-[11.5px]"
            >
              <option value="all">All payments</option>
              <ApiOptions group="paymentStatus" />
            </select>
            <select aria-label="Sort orders" className="select w-auto py-2 text-xs" value={sort} onChange={e => setSort(e.target.value)}>
              <ApiOptions group="orderSort" />
            </select>
            <div role="group" aria-label="Order view" className="flex rounded-full border border-line bg-white p-1 text-xs font-semibold">
              <button type="button" aria-pressed={pipeline} onClick={() => setPipeline(true)}
                className="flex items-center gap-2 rounded-full px-3 py-2 aria-pressed:bg-forest aria-pressed:text-white">
                <Columns3 size={15} /> Order Pipeline
              </button>
              <button type="button" aria-pressed={!pipeline} onClick={() => setPipeline(false)}
                className="flex items-center gap-2 rounded-full px-3 py-2 aria-pressed:bg-forest aria-pressed:text-white">
                <Table2 size={15} /> Table
              </button>
            </div>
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
        ) : pipeline ? (
          <OrderPipeline orders={orders} onShip={setCourierOrderId} onMoved={followPipelineMove} />
        ) : orders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No orders in this view"
              description="Try another status or search, or place a fresh order."
              action={
                <button type="button" onClick={openOrder} className="btn-primary">
                  <Plus className="size-3.5" /> New Sales Order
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
                    <th>Customer / Company</th>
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
                          {order.number}{order.name && " · " + order.name}
                        </Link>
                        {order.quoteId && quoteNumbers.has(order.quoteId) && <Link className="block text-xs text-forest hover:underline"
                          href={quotesPath + "/" + encodeURIComponent(order.quoteId)}>{quoteNumbers.get(order.quoteId)}</Link>}
                        <p className="mt-0.5 text-[10px] text-muted">{formatDate(order.createdAt)}</p>
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="group flex items-center gap-2">
                          <Avatar initials={order.customerInitials} name={order.customerName} size="sm" />
                          <span className="min-w-0">
                            <span className="block max-w-[170px] truncate text-[12px] font-semibold text-emerald group-hover:underline">{order.customerName}</span>
                            {order.customer?.company && <span className="block text-xs text-ink-soft">{order.customer.company}</span>}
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
                      <p className="text-[12.5px] font-bold text-ink">{order.number}{order.name && " · " + order.name}</p>
                      {order.quoteId && <p className="text-xs text-muted">{quoteNumbers.get(order.quoteId)}</p>}
                      <div className="mt-1 flex items-center gap-1.5">
                        <Avatar initials={order.customerInitials} name={order.customerName} size="xs" />
                        <p className="truncate text-[10.5px] text-muted">
                          <span className="font-semibold text-emerald">{order.customerName}</span> · {order.city}
                        </p>
                      </div>
                    </div>
                    <span className="text-[13px] font-bold text-ink tabular">{currency(order.total)}</span>
                  </div>
                  {order.customer?.company && <p className="mt-1 text-xs text-ink-soft">{order.customer.company}</p>}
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
        {hydrated && !pipeline && <Pagination
          label="Order pages"
          {...pagination}
        />}
      </section>

      {draft ? (
        <NewOrderModal
          initialCustomerId={draft.customerId}
          onCreated={() => {
            setDraft(null);
            setOrderDraft(null);
            setPayment("all");
            setCatalogue("all");
            setSearchFilter({ tab: "pending", value: "" });
            router.push(salesOrdersHref("pending"));
          }}
          onClose={() => { setDraft(null); setOrderDraft(null); }}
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
