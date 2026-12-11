"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  LockKeyhole,
  PackagePlus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { isChemicalCategory, type StockHealth, type StockItem } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { inventoryStockSections, warehouseLocations } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { listStockLevels } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { RestockModal } from "@/components/inventory/restock-modal";
import { StockActions } from "@/components/inventory/stock-actions";
import { MovementActions } from "@/components/inventory/movement-actions";
import { LeadStockNotifications } from "@/components/inventory/lead-stock-notifications";
import { InventoryStockSection, type StockSection } from "@/components/inventory/inventory-stock-section";
import { ProductReturns } from "@/components/inventory/product-returns";
import { cn } from "@/lib/utils";
import { warehouseLocation } from "@/lib/warehouses";

export default function InventoryPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Inventory" />}><InventoryDashboard /></Suspense>;
}

const stockSectionIcons = {
  "stock-in": ArrowDownToLine,
  "stock-out": ArrowUpFromLine,
  "reserved-stock": LockKeyhole,
  "quarantine-stock": ShieldAlert,
  "stock-adjustments": SlidersHorizontal,
  "low-stock-alerts": AlertTriangle,
  "stock-valuation": CircleDollarSign,
  "stock-movements": ArrowLeftRight,
} satisfies Record<StockSection, typeof Boxes>;

const inventorySections = [
  { id: "overview", label: "Stock Overview", icon: Boxes },
  ...(Object.keys(inventoryStockSections) as StockSection[]).map((id) => ({
    id, label: inventoryStockSections[id], icon: stockSectionIcons[id],
  })),
  { id: "adjustments-returns", label: "Adjustments & Returns", icon: ClipboardList },
] as const;

function InventoryDashboard() {
  const params = useSearchParams();
  const active = inventorySections.find(({ id }) => id === params.get("section")) ?? inventorySections[0];
  const initialFilter = params.get("stock") === "attention" ? "attention" : "all";
  const initialSearch = params.get("search") ?? "";
  const initialWarehouse = params.get("warehouse") || "all";

  return <div className="min-w-0 space-y-5">
    <section className="chemical-catalogue-hero space-y-5 rounded-[26px] border border-line px-4 py-5 shadow-card sm:px-6">
      <PageHeader eyebrow="ERP" title="Inventory" />
      <nav aria-label="Inventory dashboard sections" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {inventorySections.map(({ id, label, icon: Icon }) => {
          const selected = id === active.id;
          const query = new URLSearchParams(params.toString());
          if (id === "overview") query.delete("section");
          else query.set("section", id);
          const search = query.toString();
          return <Link key={id} href={search ? `/inventory?${search}` : "/inventory"} scroll={false}
            aria-current={selected ? "page" : undefined}
            className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition sm:px-3",
              selected ? "border-forest bg-forest text-white shadow-sm" : "border-line bg-surface/90 text-ink-soft hover:border-emerald/40 hover:bg-mint/60")}>
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", selected ? "bg-white/15" : "bg-mint text-forest")}>
              <Icon aria-hidden="true" className="size-4" />
            </span>
            {label}
          </Link>;
        })}
      </nav>
    </section>
    {active.id === "overview" ? <InventoryContent key={JSON.stringify([initialFilter, initialSearch, initialWarehouse])}
      initialFilter={initialFilter} initialSearch={initialSearch} initialWarehouse={initialWarehouse} />
      : active.id === "adjustments-returns" ? <ProductReturns embedded />
      : <InventoryStockSection key={active.id} section={active.id} />}
  </div>;
}

function InventoryContent({ initialFilter, initialSearch, initialWarehouse }: {
  initialFilter: "all" | "attention";
  initialSearch: string;
  initialWarehouse: string;
}) {
  const { state, user, hydrated } = useCrm();
  const isAdmin = user?.role === "admin";
  const [filter, setFilter] = useState<"all" | "attention" | StockHealth>(initialFilter);
  const [search, setSearch] = useState(initialSearch);
  const [warehouse, setWarehouse] = useState(initialWarehouse);
  const [catalogue, setCatalogue] = useState("all");
  const [restockOpen, setRestockOpen] = useState(false);
  const [restockProduct, setRestockProduct] = useState<string | undefined>(undefined);
  const [stock, setStock] = useState<{ userId: string; items: StockItem[] }>();
  const [stockError, setStockError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;
  const { products, orders } = state;

  useEffect(() => {
    if (!hydrated || !userId) return;
    const controller = new AbortController();
    void listStockLevels(controller.signal).then(
      ({ items }) => {
        if (controller.signal.aborted) return;
        setStock({ userId, items });
        setStockError("");
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setStockError(error instanceof Error ? error.message : "Could not load stock levels.");
      },
    );
    return () => controller.abort();
  }, [hydrated, userId, products, orders, attempt]);

  const stockItems = stock?.userId === userId ? stock?.items : undefined;

  const rows = useMemo(() => {
    const productsById = new Map(products.map((product) => [product.id, product]));
    return (stockItems ?? []).flatMap((item) => {
      const product = productsById.get(item.productId);
      return product && product.status !== "archived"
        ? [{
          ...product,
          stock: item.onHand,
          warehouse: item.warehouse,
          reorderLevel: item.reorderLevel,
          reserved: item.reserved,
          health: item.health,
        }]
        : [];
    });
  }, [products, stockItems]);

  const assignedLocations = new Set(rows.map((row) => warehouseLocation(row.warehouse)).filter(Boolean));
  const warehouses = [...new Set([...warehouseLocations, ...assignedLocations, ...(initialWarehouse === "all" ? [] : [initialWarehouse])])];
  const scopedRows = useMemo(
    () => rows.filter((row) =>
      (warehouse === "all" || warehouseLocation(row.warehouse) === warehouse) &&
      (catalogue === "all" || isChemicalCategory(row.category)),
    ),
    [rows, warehouse, catalogue],
  );
  const scopedIds = new Set(scopedRows.map(({ id }) => id));
  const recentMovements = state.movements
    .filter((movement) => scopedIds.has(movement.productId))
    .slice(0, 8);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedRows
      .filter((row) => {
        const matchesSearch =
          !term || [row.name, row.sku, row.chemicalName, row.casNumber, row.lotNumber, row.warehouse].filter(Boolean).join(" ").toLowerCase().includes(term);
        const matchesFilter = filter === "all" || row.health === filter
          || (filter === "attention" && row.health !== "healthy");
        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => a.stock / (a.reorderLevel || 1) - b.stock / (b.reorderLevel || 1));
  }, [scopedRows, search, filter]);
  const pagination = usePagination(filtered, JSON.stringify([search.trim().toLowerCase(), filter, warehouse, catalogue]));

  const stats = useMemo(() => {
    const units = scopedRows.reduce((sum, row) => sum + row.stock, 0);
    const value = scopedRows.reduce((sum, row) => sum + row.cost * row.stock, 0);
    const low = scopedRows.filter((row) => row.health === "low").length;
    const critical = scopedRows.filter((row) => row.health === "critical" || row.health === "out").length;
    return { units, value, low, critical };
  }, [scopedRows]);

  const firstCritical = scopedRows.find((row) => row.health === "critical" || row.health === "out");
  const watchProducts = scopedRows.filter((row) => row.health !== "healthy").slice(0, 3);

  const openRestock = (productId?: string) => {
    setRestockProduct(productId);
    setRestockOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Stockroom"
        title="Stock Overview"
        titleAs="h2"
        description="Track inventory and replenish low stock."
        actions={isAdmin ? (
            <button type="button" disabled={scopedRows.length === 0} onClick={() => openRestock(undefined)} className="btn-primary">
              <PackagePlus className="size-3.5" /> Receive stock
            </button>
        ) : null}
      />

      <LeadStockNotifications />
      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Available units", value: units(stats.units), hint: `${scopedRows.length} SKUs`, icon: <Boxes className="size-4" />, accent: "#2f7a54" },
          { label: "Inventory value", value: currency(stats.value, true), hint: "At cost price", icon: <WarehouseIcon className="size-4" />, accent: "#4e7a8a" },
          { label: "Running low", value: String(stats.low), hint: "At or below reorder level", icon: <AlertTriangle className="size-4" />, accent: "#c9a24b" },
          { label: "Critical / out", value: String(stats.critical), hint: "Needs replenishment", icon: <AlertTriangle className="size-4" />, accent: "#b06a7a" },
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
              <span className="flex size-7 items-center justify-center rounded-full" style={{ background: `${stat.accent}18`, color: stat.accent }}>
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[25px] leading-none text-ink tabular">{stockItems ? stat.value : "—"}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section>

      {stats.critical > 0 ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-600/15 bg-gold-soft/35 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-600/10 text-amber-700">
              <AlertTriangle className="size-4" />
            </span>
            <div>
              <p className="text-[12.5px] font-bold text-amber-900">
                {stats.critical} {stats.critical === 1 ? "product is" : "products are"} at critical stock
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900/65">
                {firstCritical
                  ? `${firstCritical.name} is ${firstCritical.health === "out" ? "out of stock" : "critically low"}. Review it before the next dispatch.`
                  : "Review the affected products before the next dispatch."}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <section className="card overflow-hidden">
        <div className="grid grid-cols-2 items-center gap-2.5 border-b border-line/70 bg-paper/40 p-4 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="relative col-span-2 min-w-0 lg:col-span-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              aria-label="Search stock levels"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search SKU or product…"
              className="input h-10 py-0 pl-9 text-xs"
            />
          </div>
          <select aria-label="Stock status" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="select h-10 min-w-0 py-0 text-xs">
            <option value="all">All stock ({scopedRows.length})</option>
            <option value="attention">Needs restock ({stats.low + stats.critical})</option>
            <option value="healthy">Healthy ({scopedRows.filter((row) => row.health === "healthy").length})</option>
            <option value="low">Low ({stats.low})</option>
            <option value="critical">Critical ({scopedRows.filter((row) => row.health === "critical").length})</option>
            <option value="out">Out ({scopedRows.filter((row) => row.health === "out").length})</option>
          </select>
          <select aria-label="Catalogue" value={catalogue} onChange={(event) => setCatalogue(event.target.value)} className="select h-10 min-w-0 py-0 text-xs">
            <option value="all">All items</option>
            <option value="chemical">Chemical samples</option>
          </select>
          <select aria-label="Warehouse" value={warehouse} onChange={(event) => setWarehouse(event.target.value)} className="select h-10 min-w-0 py-0 text-xs">
            <option value="all">All warehouses</option>
            {warehouses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>

        {stockError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4 text-sm">
            <p className="text-clay">{stockError}</p>
            <button type="button" className="btn-secondary" onClick={() => { setStockError(""); setAttempt((current) => current + 1); }}>Retry</button>
          </div>
        )}
        {!stockItems ? (
          !stockError && <p role="status" className="p-4 text-sm text-muted">Loading stock levels…</p>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            {warehouse !== "all" && scopedRows.length === 0 ? (
              <EmptyState
                title={`No products assigned to ${warehouse}`}
                action={isAdmin ? <Link href="/products" className="btn-secondary">Open products</Link> : undefined}
              />
            ) : <EmptyState title="Nothing matches that view" description="Try another warehouse, stock filter, or search term." />}
          </div>
        ) : <>
          <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
            {pagination.items.map((row) => <li key={row.id} className="min-w-0 space-y-3 rounded-xl border border-line bg-surface p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={{ pathname: "/products", query: { search: row.sku } }} className="break-words text-sm font-bold text-forest hover:underline">{row.name}</Link>
                  <p className="break-words text-xs text-muted">{row.sku} · {row.warehouse}</p>
                </div>
                <StatusBadge kind="stock" value={row.health} />
              </div>
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted">Available</dt><dd className="font-semibold tabular-nums">{units(row.stock)}</dd></div>
                <div><dt className="text-muted">Reserved</dt><dd className="font-semibold tabular-nums">{units(row.reserved)}</dd></div>
                <div><dt className="text-muted">Reorder at</dt><dd className="font-semibold tabular-nums">{units(row.reorderLevel)}</dd></div>
              </dl>
              {isAdmin && <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => openRestock(row.id)} className="btn-secondary"><PackagePlus className="size-3.5" /> Restock</button>
                <StockActions product={row} />
              </div>}
            </li>)}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="data-table min-w-[860px]">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Warehouse</th>
                  <th>Available</th>
                  <th>Reserved</th>
                  <th>Stock level</th>
                  <th>Health</th>
                  {isAdmin ? <th className="text-right">Action</th> : null}
                </tr>
              </thead>
              <tbody>
                {pagination.items.map((row) => {
                  const ratio = Math.min(100, (row.stock / (row.reorderLevel * 3 || 1)) * 100);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[9px] font-bold text-white"
                            style={{ background: `linear-gradient(140deg, ${row.accent[0]}, ${row.accent[1]})` }}
                          >
                            {row.name.slice(0, 2)}
                          </span>
                          <div>
                            <Link href={{ pathname: "/products", query: { search: row.sku } }} className="text-[12px] font-bold text-ink hover:text-forest hover:underline">
                              {row.name}
                            </Link>
                            <p className="text-[10px] text-muted">{row.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[11px]">{row.warehouse}</td>
                      <td className={cn("font-bold tabular", row.stock === 0 && "text-rose")}>{row.stock}</td>
                      <td className="tabular">{row.reserved}</td>
                      <td>
                        <div className="w-24">
                          <div className="h-1.5 overflow-hidden rounded-full bg-paper-deep">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                row.health === "healthy"
                                  ? "bg-emerald"
                                  : row.health === "low"
                                    ? "bg-gold"
                                    : "bg-rose",
                              )}
                              style={{ width: `${Math.max(ratio, 3)}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[9px] text-muted">reorder at {row.reorderLevel}</p>
                        </div>
                      </td>
                      <td><StatusBadge kind="stock" value={row.health} /></td>
                      {isAdmin ? <td>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRestock(row.id)}
                            className="btn-secondary px-2.5 py-1.5 text-[10.5px]"
                          >
                            <PackagePlus className="size-3" /> Restock
                          </button>
                          <StockActions product={row} />
                        </div>
                      </td> : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>}
        {hydrated && pagination.total > 0 && (
          <Pagination label="Stock level pages" {...pagination} summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} products`} />
        )}
      </section>

      <section className="grid gap-3.5 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5">
            <div>
              <p className="eyebrow">Movements</p>
              <h2 className="section-title mt-1">The last few comings and goings</h2>
            </div>
            <span className="chip bg-paper text-muted ring-line">Live ledger</span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="data-table min-w-[560px]">
              <thead>
                <tr>
                  <th>Movement</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Reference</th>
                  <th>By</th>
                  <th className="text-right">Date</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {recentMovements.length === 0 ? (
                  <tr><td colSpan={isAdmin ? 7 : 6} className="text-center text-muted">No recent movements for this view.</td></tr>
                ) : null}
                {recentMovements.map((movement) => {
                  const product = state.products.find((item) => item.id === movement.productId);
                  const quantity = movement.type === "out" ? -Math.abs(movement.quantity) : movement.quantity;
                  return (
                    <tr key={movement.id}>
                      <td>
                        <span className={cn("chip", movement.type === "in" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-rose-50 text-rose-700 ring-rose-600/15")}>
                          {movement.type === "in" ? <ArrowDownLeft className="size-3" /> : <ArrowUpRight className="size-3" />}
                          {movement.type === "in" ? "Stock in" : movement.type === "out" ? "Stock out" : "Adjust"}
                        </span>
                        {movement.voidedAt && <span className="block text-xs text-clay">Voided</span>}
                      </td>
                      <td className="text-[11.5px] font-semibold text-ink">{product?.name ?? "—"}</td>
                      <td className={cn("font-bold tabular", quantity > 0 ? "text-emerald" : "text-rose")}>
                        {quantity > 0 ? "+" : ""}{quantity}
                      </td>
                      <td className="text-[11px] text-muted">{movement.reference}</td>
                      <td className="text-[11px]">{movement.createdBy}</td>
                      <td className="text-right text-[10.5px] text-muted">{formatDate(movement.createdAt)}</td>
                      {isAdmin && <td><MovementActions item={movement} /></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <p className="eyebrow">Warehouse</p>
          <h2 className="section-title mt-1">
            {warehouse === "all"
              ? `${warehouses.length} warehouse locations`
              : warehouse}
          </h2>
          <p className="mt-1 text-[11px] text-muted">
            {warehouse === "all" ? `${assignedLocations.size} with assigned products` : `${scopedRows.length} assigned SKUs`}
          </p>
          <div className="mt-4 space-y-3">
            {[
              { label: "SKUs", value: String(scopedRows.length), accent: "#2f7a54" },
              { label: "Available units", value: units(scopedRows.reduce((sum, row) => sum + row.stock, 0)), accent: "#4e7a8a" },
              { label: "Stock value", value: currency(scopedRows.reduce((sum, row) => sum + row.cost * row.stock, 0), true), accent: "#c9a24b" },
              { label: "Below reorder level", value: String(scopedRows.filter((row) => row.health !== "healthy").length), accent: "#b06a7a" },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between border-b border-line/60 pb-2 last:border-0 last:pb-0">
                <span className="text-[11px] text-muted">{item.label}</span>
                <span className="text-[12px] font-bold tabular" style={{ color: item.accent }}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-mint/30 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-forest">Restock watch</p>
            <p className="mt-1 text-[11px] leading-relaxed text-forest/70">
              {scopedRows.length === 0
                ? "No stock records in this view."
                : watchProducts.length > 0
                  ? `${watchProducts.map((product) => product.name).join(", ")} ${watchProducts.length === 1 ? "is" : "are"} below reorder level.`
                  : "All products in this view are above reorder level."}
            </p>
          </div>
        </div>
      </section>

      {isAdmin && restockOpen ? <RestockModal
        open
        onClose={() => setRestockOpen(false)}
        productId={restockProduct}
        productIds={scopedIds}
        warehouse={warehouse === "all" ? undefined : warehouse}
      /> : null}
    </div>
  );
}

function units(value: number) {
  return value.toLocaleString("en-IN");
}
