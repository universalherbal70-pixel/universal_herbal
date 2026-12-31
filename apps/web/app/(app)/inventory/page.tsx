"use client";

import { hasAdminAccess } from "@herbal/types";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  PackagePlus,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { isChemicalCategory, type StockHealth, type StockItem } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { inventoryStockSections } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { listStockLevels, listWarehouseDirectory, type WarehouseDirectoryEntry } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { RestockModal } from "@/components/inventory/restock-modal";
import { StockDetails } from "@/components/inventory/stock-details";
import { MovementActions } from "@/components/inventory/movement-actions";
import { LeadStockNotifications } from "@/components/inventory/lead-stock-notifications";
import { InventoryStockSection, type StockSection } from "@/components/inventory/inventory-stock-section";
import { ProductReturns } from "@/components/inventory/product-returns";
import { cn } from "@/lib/utils";
import { warehouseLocation } from "@/lib/warehouses";

export default function InventoryPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Inventory" />}><InventoryDashboard /></Suspense>;
}

const inventorySections = [
  { id: "overview", label: "Stock Overview" },
  ...(Object.keys(inventoryStockSections) as StockSection[]).map((id) => ({
    id, label: inventoryStockSections[id],
  })),
  { id: "adjustments-returns", label: "Adjustments & Returns" },
] as const;

const inventoryTabs = [
  { id: "overview", label: "Stock Overview" },
  { id: "stock-movements", label: "Movements" },
  { id: "adjustments-returns", label: "Returns" },
];
const inventoryViews = {
  overview: ["overview", "reserved-stock", "low-stock-alerts", "stock-valuation"],
  "stock-movements": ["stock-movements", "stock-in", "stock-out", "stock-adjustments"],
  "adjustments-returns": ["adjustments-returns", "quarantine-stock"],
} as const;

function InventoryDashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const active = inventorySections.find(({ id }) => id === params.get("section")) ?? inventorySections[0];
  const initialFilter = params.get("stock") === "attention" ? "attention" : "all";
  const initialSearch = params.get("search") ?? "";
  const initialWarehouse = params.get("warehouse") || "all";

  const currentTab = active.id === "quarantine-stock" || active.id === "adjustments-returns" ? "adjustments-returns"
    : (inventoryViews["stock-movements"] as readonly string[]).includes(active.id) ? "stock-movements" : "overview";
  function navigate(id: string) {
    const query = new URLSearchParams(params.toString());
    if (id === "overview") query.delete("section");
    else query.set("section", id);
    const search = query.toString();
    router.push(search ? `/inventory?${search}` : "/inventory", { scroll: false });
  }

  const sectionTabs = <nav aria-label="Inventory dashboard sections">
    <Tabs items={inventoryTabs} value={currentTab} layoutId="inventory-dashboard-tabs" onChange={navigate} />
  </nav>;
  const viewFilter = <select aria-label="Inventory view" className="select w-auto max-w-full py-2 text-[11.5px]"
    value={active.id} onChange={(event) => navigate(event.target.value)}>
    {inventoryViews[currentTab].map((id) => (
      <option key={id} value={id}>{inventorySections.find((section) => section.id === id)?.label}</option>
    ))}
  </select>;

  return <div className="min-w-0 space-y-5">
    <PageHeader eyebrow="ERP" title="Inventory" />
    {active.id === "overview" ? <InventoryContent key={JSON.stringify([initialFilter, initialSearch, initialWarehouse])}
      initialFilter={initialFilter} initialSearch={initialSearch} initialWarehouse={initialWarehouse} sectionTabs={sectionTabs} viewFilter={viewFilter} />
      : active.id === "adjustments-returns" ? <ProductReturns embedded sectionTabs={sectionTabs} viewFilter={viewFilter} />
      : <InventoryStockSection key={active.id} section={active.id} sectionTabs={sectionTabs} viewFilter={viewFilter} />}
  </div>;
}

function InventoryContent({ initialFilter, initialSearch, initialWarehouse, sectionTabs, viewFilter }: {
  initialFilter: "all" | "attention";
  initialSearch: string;
  initialWarehouse: string;
  sectionTabs: ReactNode;
  viewFilter: ReactNode;
}) {
  const { state, user, hydrated } = useCrm();
  const isAdmin = hasAdminAccess(user?.role);
  const [filter, setFilter] = useState<"all" | "attention" | StockHealth>(initialFilter);
  const [search, setSearch] = useState(initialSearch);
  const [warehouse, setWarehouse] = useState(initialWarehouse);
  const [catalogue, setCatalogue] = useState("all");
  const [restockOpen, setRestockOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>();
  const [stock, setStock] = useState<{ userId: string; items: StockItem[]; directory: WarehouseDirectoryEntry[] }>();
  const [stockError, setStockError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;
  const { products, orders } = state;

  useEffect(() => {
    if (!hydrated || !userId) return;
    const controller = new AbortController();
    void Promise.all([listStockLevels(controller.signal), listWarehouseDirectory(controller.signal)]).then(
      ([{ items }, directory]) => {
        if (controller.signal.aborted) return;
        setStock({ userId, items, directory });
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
          held: item.receivedOnHold ?? 0,
          warehouse: item.warehouse,
          reorderLevel: item.reorderLevel,
          reserved: item.reserved,
          health: item.health,
        }]
        : [];
    });
  }, [products, stockItems]);

  const assignedLocations = new Set(rows.map((row) => warehouseLocation(row.warehouse)).filter(Boolean));
  const directory = new Map(stock?.directory.filter(row => row.scope === "warehouse" && !row.archived).map(row => [row.name, row.label]));
  const warehouses = [...new Set([...directory.keys(), ...assignedLocations, ...(initialWarehouse === "all" ? [] : [initialWarehouse])])];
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

  const selectedProduct = rows.find(({ id }) => id === selectedProductId);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Stockroom"
        title="Stock Overview"
        titleAs="h2"
        description="Track inventory and replenish low stock."
        actions={isAdmin ? (
            <button type="button" disabled={scopedRows.length === 0} onClick={() => setRestockOpen(true)} className="btn-primary">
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
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900">
                {firstCritical
                  ? `${firstCritical.name} is ${firstCritical.health === "out" ? "out of stock" : "critically low"}. Review it before the next dispatch.`
                  : "Review the affected products before the next dispatch."}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label="Search stock levels" placeholder="Search SKU or product">
            {viewFilter}
            <select aria-label="Stock status" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="select w-auto max-w-full py-2 text-[11.5px]">
              <option value="all">All stock ({scopedRows.length})</option>
              <option value="attention">Needs restock ({stats.low + stats.critical})</option>
              <option value="healthy">Healthy ({scopedRows.filter((row) => row.health === "healthy").length})</option>
              <option value="low">Low ({stats.low})</option>
              <option value="critical">Critical ({scopedRows.filter((row) => row.health === "critical").length})</option>
              <option value="out">Out ({scopedRows.filter((row) => row.health === "out").length})</option>
            </select>
            <select aria-label="Catalogue" value={catalogue} onChange={(event) => setCatalogue(event.target.value)} className="select w-auto max-w-full py-2 text-[11.5px]">
              <option value="all">All items</option>
              <option value="chemical">Chemical samples</option>
            </select>
            <select aria-label="Warehouse" value={warehouse} onChange={(event) => setWarehouse(event.target.value)} className="select w-auto max-w-full py-2 text-[11.5px]">
              <option value="all">All warehouses</option>
              {warehouses.map((item) => <option key={item} value={item}>{directory.get(item) ?? item}</option>)}
            </select>
          </SearchFilters>
          {sectionTabs}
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
                  <button type="button" aria-haspopup="dialog" onClick={() => setSelectedProductId(row.id)}
                    className="break-words text-left text-sm font-bold text-forest hover:underline">{row.name}</button>
                  <p className="break-words text-xs text-muted">{row.sku} · {row.warehouse}</p>
                </div>
                <StatusBadge kind="stock" value={row.health} />
              </div>
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted">Available</dt><dd className="font-semibold tabular-nums">{units(row.stock)}{row.held > 0 && <span className="block text-xs text-amber-800">+{units(row.held)} held</span>}</dd></div>
                <div><dt className="text-muted">Reserved</dt><dd className="font-semibold tabular-nums">{units(row.reserved)}</dd></div>
                <div><dt className="text-muted">Reorder at</dt><dd className="font-semibold tabular-nums">{units(row.reorderLevel)}</dd></div>
              </dl>
              <StockDetailsButton isAdmin={isAdmin} onClick={() => setSelectedProductId(row.id)} />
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
                  <th className="text-right">Actions</th>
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
                            <button type="button" aria-haspopup="dialog" onClick={() => setSelectedProductId(row.id)}
                              className="text-left text-[12px] font-bold text-forest hover:underline">
                              {row.name}
                            </button>
                            <p className="text-[10px] text-muted">{row.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[11px]">{row.warehouse}</td>
                      <td className={cn("font-bold tabular", row.stock === 0 && "text-rose")}>{row.stock}{row.held > 0 && <span className="block text-xs text-amber-800">+{units(row.held)} held</span>}</td>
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
                      <td className="text-right">
                        <StockDetailsButton isAdmin={isAdmin} onClick={() => setSelectedProductId(row.id)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>}
        {hydrated && pagination.total > 0 && (
          <Pagination label="Stock level pages" {...pagination} />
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
          <div role="region" aria-label="Inventory movements" tabIndex={0} className="mt-3 overflow-x-auto focus-visible:outline-2 focus-visible:outline-forest">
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
                <span className="text-[12px] font-bold tabular text-ink-soft">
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

      {selectedProduct && <StockDetails key={selectedProduct.id} product={selectedProduct} onClose={() => setSelectedProductId(undefined)} />}
      {isAdmin && restockOpen ? <RestockModal
        open
        onClose={() => setRestockOpen(false)}
        productIds={scopedIds}
        warehouse={warehouse === "all" ? undefined : warehouse}
      /> : null}
    </div>
  );
}

function StockDetailsButton({ isAdmin, onClick }: { isAdmin: boolean; onClick: () => void }) {
  const Icon = isAdmin ? SlidersHorizontal : ArrowUpRight;
  return (
    <button type="button" aria-haspopup="dialog" onClick={onClick}
      className="inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-forest/15 bg-mint/45 px-3 text-xs font-semibold text-forest transition-colors hover:border-forest/30 hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
      <Icon aria-hidden="true" className="size-3.5" />
      {isAdmin ? "Manage stock" : "View details"}
    </button>
  );
}

function units(value: number) {
  return value.toLocaleString("en-IN");
}
