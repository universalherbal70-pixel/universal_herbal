"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardCheck, FileText, FlaskConical, Package, RefreshCw, ShoppingCart, Warehouse } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { isChemicalCategory, type ProductReturn, type PurchaseOrder, type QuoteRecord, type StockItem } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { listProductReturns, listPurchaseOrders, listQuotes, listStockLevels } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { LeadStockNotifications } from "@/components/inventory/lead-stock-notifications";

interface InventoryOverview {
  stock?: StockItem[];
  quotes?: QuoteRecord[];
  purchases?: PurchaseOrder[];
  returns?: ProductReturn[];
  unavailable: string[];
}

const count = new Intl.NumberFormat("en-IN");
const dateOnly = (date: string) => formatDate(`${date}T00:00:00`);
const returnNumber = (number: number) => `RET-${String(number).padStart(3, "0")}`;
const stockPriority = { out: 0, critical: 1, low: 2, healthy: 3 };

export function InventoryDashboard() {
  const { state, hydrated, refresh, error: workspaceError } = useCrm();
  const [overview, setOverview] = useState<InventoryOverview>();
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.allSettled([
      listStockLevels(signal), listQuotes(signal), listPurchaseOrders(signal), listProductReturns(signal),
      attempt > 0 ? refresh() : Promise.resolve(),
    ]).then(([stock, quotes, purchases, returns]) => {
      if (signal.aborted) return;
      const unavailable = [
        stock.status === "rejected" && "Stock levels",
        quotes.status === "rejected" && "Quotes",
        purchases.status === "rejected" && "Purchase orders",
        returns.status === "rejected" && "Returns",
      ].filter((label): label is string => Boolean(label));
      setOverview({
        stock: stock.status === "fulfilled" ? stock.value.items : undefined,
        quotes: quotes.status === "fulfilled" ? quotes.value.rows : undefined,
        purchases: purchases.status === "fulfilled" ? purchases.value : undefined,
        returns: returns.status === "fulfilled" ? returns.value : undefined,
        unavailable,
      });
      setRefreshing(false);
    });
    return () => controller.abort();
  }, [attempt, refresh]);

  const catalogueLoaded = hydrated && (!workspaceError || state.products.length > 0);
  const ordersLoaded = hydrated && (!workspaceError || state.orders.length > 0);
  const unavailable = [...(overview?.unavailable ?? [])];
  if (hydrated && !catalogueLoaded) unavailable.push("Chemical samples");
  if (hydrated && !ordersLoaded) unavailable.push("Sales orders");
  const samples = catalogueLoaded ? state.products.filter((item) => item.status === "active" && isChemicalCategory(item.category)) : undefined;
  const orders = ordersLoaded ? state.orders.filter((item) => item.status !== "delivered" && item.status !== "cancelled") : undefined;
  const archivedProducts = new Set(state.products.filter(({ status }) => status === "archived").map(({ id }) => id));
  const stock = overview?.stock?.filter(({ productId }) => !archivedProducts.has(productId));
  const stockAttention = stock?.filter((item) => item.health !== "healthy")
    .sort((a, b) => stockPriority[a.health] - stockPriority[b.health] || a.onHand - b.onHand);
  const ordered = overview?.purchases?.filter((item) => item.status === "ordered");
  const pendingCredits = overview?.returns?.filter((item) => item.creditStatus === "Pending");
  const cards = [
    { label: "Chemical Samples", href: "/samples", icon: FlaskConical,
      value: samples?.length, caption: "Active samples",
      detail: samples ? `${count.format(samples.filter((item) => item.sdsUrl).length)} with a safety data sheet` : undefined },
    { label: "Stock Levels", href: "/inventory", icon: Warehouse,
      value: stock?.length, caption: "Stock lines",
      detail: stockAttention ? `${count.format(stockAttention.length)} need attention` : undefined },
    { label: "Quotes", href: "/inventory/quotes", icon: FileText,
      value: overview?.quotes?.length, caption: "Quotes on record",
      detail: overview?.quotes ? `${count.format(overview.quotes.filter((item) => item.status === "Sent").length)} sent` : undefined },
    { label: "Sales Orders", href: "/orders", icon: ShoppingCart,
      value: orders?.length, caption: "Open orders",
      detail: orders ? `${currency(orders.reduce((total, item) => total + item.total, 0))} open order value` : undefined },
    { label: "Purchase Orders", href: "/inventory/purchase-orders", icon: Package,
      value: overview?.purchases?.length, caption: "Purchase orders on record",
      detail: ordered ? `${count.format(ordered.length)} marked ordered` : undefined },
    { label: "Adjustments & Returns", href: "/inventory/adjustments-returns", icon: ClipboardCheck,
      value: overview?.returns?.length, caption: "Product returns",
      detail: pendingCredits ? `${count.format(pendingCredits.length)} with credit pending` : undefined },
  ];

  return <div className="space-y-5">
    <PageHeader eyebrow="Workspace" title="Inventory"
      actions={<button type="button" className="btn-secondary" disabled={refreshing} onClick={() => {
        setRefreshing(true);
        setAttempt((value) => value + 1);
      }}><RefreshCw className="size-4" /> {refreshing ? "Refreshing..." : "Refresh"}</button>} />
    {!!unavailable.length && <p role="alert" className="card px-4 py-3 text-sm text-clay">
      Could not load {unavailable.join(", ")}. Refresh to try again.
    </p>}
    <LeadStockNotifications />
    <section aria-label="Inventory metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(({ label, href, icon: Icon, value, caption, detail }) => <Link key={href} href={href}
        className="card group flex min-w-0 flex-col gap-4 p-4 transition hover:border-forest/40 hover:bg-paper focus-visible:outline-forest sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mint/70 text-forest"><Icon className="size-4" aria-hidden="true" /></span>
          <h2 className="flex-1 text-sm font-bold text-ink">{label}</h2>
          <ArrowRight aria-hidden="true" className="size-4 text-muted group-hover:text-forest" />
        </div>
        <div>
          <p className="text-3xl font-bold tabular text-ink">{value === undefined ? "-" : count.format(value)}</p>
          <p className="mt-1 text-xs font-semibold text-ink-soft">{caption}</p>
          {detail && <p className="mt-2 text-xs text-muted">{detail}</p>}
        </div>
      </Link>)}
    </section>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section className="card min-w-0 overflow-hidden" aria-labelledby="stock-attention">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="section-title" id="stock-attention">Stock needing attention</h2>
          <Link href="/inventory?stock=attention" className="text-xs font-semibold text-forest hover:underline">View stock levels</Link>
        </div>
        {!stockAttention ? <p className="p-4 text-sm text-muted">{overview ? "Stock levels unavailable." : "Loading stock levels..."}</p>
          : !stockAttention.length ? <div className="p-4"><EmptyState title="No stock alerts" /></div>
          : <div role="region" aria-labelledby="stock-attention" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-forest"><table className="data-table min-w-[390px]">
            <thead><tr><th scope="col">Product</th><th scope="col">Warehouse</th><th scope="col">On hand / reorder</th><th scope="col">Status</th></tr></thead>
            <tbody>{stockAttention.slice(0, 5).map((item) => <tr key={`${item.productId}:${item.warehouse}`}>
              <td><span className="block font-semibold">{item.productName}</span><span className="text-xs text-muted">{item.sku}</span></td>
              <td>{item.warehouse}</td><td className="whitespace-nowrap tabular">{item.onHand} / {item.reorderLevel}</td>
              <td><StatusBadge kind="stock" value={item.health} /></td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      <section className="card min-w-0 overflow-hidden" aria-labelledby="recent-returns">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="section-title" id="recent-returns">Recent returns</h2>
          <Link href="/inventory/adjustments-returns" className="text-xs font-semibold text-forest hover:underline">View returns</Link>
        </div>
        {!overview?.returns ? <p className="p-4 text-sm text-muted">{overview ? "Returns unavailable." : "Loading returns..."}</p>
          : !overview.returns.length ? <div className="p-4"><EmptyState title="No product returns yet" /></div>
          : <div role="region" aria-labelledby="recent-returns" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-forest"><table className="data-table min-w-[390px]">
            <thead><tr><th scope="col">Return</th><th scope="col">Customer / Vendor</th><th scope="col">Stock status</th></tr></thead>
            <tbody>{overview.returns.slice(0, 5).map((record) => <tr key={record.id}>
              <td><span className="block whitespace-nowrap font-semibold">{returnNumber(record.number)}</span><span className="text-xs text-muted">{dateOnly(record.returnedOn)}</span></td>
              <td><span className="block font-semibold">{record.party}</span><span className="text-xs capitalize text-muted">{record.kind}</span></td>
              <td>{record.stockStatus}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </div>
  </div>;
}
