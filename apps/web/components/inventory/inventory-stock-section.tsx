"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { inventoryStockSections } from "@herbal/config";
import { currency, formatDate } from "@herbal/shared";
import { productReturnStockStatuses, type InventoryMovement, type Paginated, type ProductReturn, type StockItem } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { RestockModal } from "@/components/inventory/restock-modal";
import { StockActions } from "@/components/inventory/stock-actions";
import { MovementActions } from "@/components/inventory/movement-actions";
import { ReturnAdminActions } from "@/components/inventory/product-returns";
import { listProductReturns, listStockLevels, listStockMovements } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export type StockSection = keyof typeof inventoryStockSections;

const movementTypes = {
  "stock-in": "in",
  "stock-out": "out",
  "stock-adjustments": "adjustment",
} as const;
const movementLabels = { in: "Stock in", out: "Stock out", adjustment: "Adjustment" };
const units = new Intl.NumberFormat("en-IN");
const errorText = (reason: unknown) => reason instanceof Error ? reason.message : "Could not load inventory.";

export function InventoryStockSection({ section, sectionTabs, viewFilter }: { section: StockSection; sectionTabs: ReactNode; viewFilter: ReactNode }) {
  const { user, state } = useCrm();
  const [receiving, setReceiving] = useState(false);
  const [search, setSearch] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const productIds = new Set(state.products.filter(({ status }) => status !== "archived").map(({ id }) => id));
  const title = inventoryStockSections[section];
  const movementType = movementTypes[section as keyof typeof movementTypes];
  const movementView = Boolean(movementType) || section === "stock-movements";
  const warehouses = [...new Set([...state.products, ...state.movements].map((item) => item.warehouse).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const filters = { search: search.trim(), warehouse };
  const toolbar = <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
    <SearchFilters search={search} onSearch={setSearch}
      label={movementView ? "Search stock movement references" : "Search stock"}
      placeholder={movementView ? "Search movement reference" : "Search product or SKU"}>
      {viewFilter}
      {section !== "quarantine-stock" && <select aria-label="Warehouse" className="select w-auto max-w-full py-2 text-[11.5px]"
        value={warehouse} onChange={(event) => setWarehouse(event.target.value)}>
        <option value="">All warehouses</option>
        {warehouses.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>}
    </SearchFilters>
    {sectionTabs}
  </div>;
  return <div className="space-y-5">
    <PageHeader eyebrow="Inventory" title={title} titleAs="h2" actions={
      section === "stock-in" && user?.role === "admin"
        ? <button type="button" disabled={!productIds.size} className="btn-primary" onClick={() => setReceiving(true)}>Receive stock</button>
        : section === "stock-out"
          ? <Link href="/orders" className="btn-secondary">View sales orders</Link>
          : section === "stock-adjustments"
            ? <Link href="/inventory" className="btn-secondary">Edit stock</Link>
            : section === "quarantine-stock"
              ? <Link href="/inventory?section=adjustments-returns" scroll={false} className="btn-secondary">Manage returns</Link>
              : undefined
    } />
    {movementView ? <MovementTable type={movementType} toolbar={toolbar} filters={filters} />
      : section === "quarantine-stock" ? <QuarantineTable toolbar={toolbar} search={filters.search} />
        : <StockTable section={section} toolbar={toolbar} filters={filters} />}
    {receiving && <RestockModal open productIds={productIds} onClose={() => setReceiving(false)} />}
  </div>;
}

function InventoryTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto"><table className="data-table min-w-[40rem]">
    <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>;
}

function InventoryTableStatus({ error, onRetry }: { error: string; onRetry: () => void }) {
  return <div className="flex flex-wrap items-center gap-3 p-5">
    <p role={error ? "alert" : "status"} className={error ? "text-sm text-clay" : "text-sm text-muted"}>{error || "Loading inventory..."}</p>
    {error && <button type="button" className="btn-secondary" onClick={onRetry}>Retry</button>}
  </div>;
}

type StockFilters = { search: string; warehouse: string };

function MovementTable({ type, toolbar, filters: { search, warehouse } }: {
  type?: InventoryMovement["type"]; toolbar: ReactNode; filters: StockFilters;
}) {
  const { state: { products, movements }, user } = useCrm();
  const isAdmin = user?.role === "admin";
  const scope = JSON.stringify([search, warehouse]);
  const [position, setPosition] = useState({ scope, page: 1 });
  const page = scope === position.scope ? position.page : 1;
  if (scope !== position.scope) setPosition({ scope, page });
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ scope: string; page: number; data?: Paginated<InventoryMovement>; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    listStockMovements(page, type, controller.signal, { search, warehouse }).then(
      (data) => { if (!controller.signal.aborted) setResponse({ scope, page, data }); },
      (reason) => { if (!controller.signal.aborted) setResponse({ scope, page, error: errorText(reason) }); },
    );
    return () => controller.abort();
  }, [page, type, movements, attempt, scope, search, warehouse]);

  const current = response?.scope === scope && response.page === page ? response : undefined;
  const data = current?.data;
  const names = new Map(products.map(({ id, name }) => [id, name]));
  const start = data ? (page - 1) * data.pageSize + 1 : 0;
  const end = data ? Math.min(page * data.pageSize, data.total) : 0;
  const pagination = data && data.total > 0 && (
    <Pagination label={type === "in" ? "Stock In pages" : type === "out" ? "Stock Out pages" : "Stock movement pages"}
      page={page} pageCount={Math.ceil(data.total / data.pageSize)} onPageChange={(next) => setPosition({ scope, page: next })}
      start={start} end={end} total={data.total}
      summary={<>Showing {start}&ndash;{end} of {data.total} stock entries</>} />
  );
  return <section className="card overflow-hidden">
    {toolbar}
    {!data ? <InventoryTableStatus error={current?.error ?? ""} onRetry={() => { setResponse(undefined); setAttempt((n) => n + 1); }} />
      : data.total === 0 ? <div className="p-4"><EmptyState title={search || warehouse ? "No matching stock movements" : "No stock movements recorded in this view"} /></div>
        : <>
          <InventoryTable headers={["Date", "Product", "Movement", "Quantity", "Warehouse", "Reference", "Recorded by", ...(isAdmin ? ["Actions"] : [])]}>
            {data.data.map((item) => <tr key={item.id}>
              <td className="whitespace-nowrap">{formatDate(item.createdAt)}</td>
              <td className="font-semibold">{names.get(item.productId) ?? "Product unavailable"}</td>
              <td>{movementLabels[item.type]}{item.voidedAt && <span className="block text-xs text-clay">Voided</span>}</td>
              <td className="tabular-nums">{units.format(item.quantity)}</td>
              <td>{item.warehouse}</td><td>{item.reference}</td><td>{item.createdBy}</td>
              {isAdmin && <td><MovementActions item={item} onChanged={() => setAttempt((value) => value + 1)} /></td>}
            </tr>)}
          </InventoryTable>
          {pagination}
        </>}
  </section>;
}

function StockTable({ section, toolbar, filters: { search, warehouse } }: { section: StockSection; toolbar: ReactNode; filters: StockFilters }) {
  const { state: { products, orders }, hydrated, user } = useCrm();
  const [result, setResult] = useState<{ items?: StockItem[]; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    listStockLevels(controller.signal).then(
      ({ items }) => { if (!controller.signal.aborted) setResult({ items }); },
      (reason) => { if (!controller.signal.aborted) setResult({ error: errorText(reason) }); },
    );
    return () => controller.abort();
  }, [products, orders, attempt]);

  const active = new Map(products.filter(({ status }) => status !== "archived").map((product) => [product.id, product]));
  const reserved = section === "reserved-stock";
  const low = section === "low-stock-alerts";
  const canEditStock = user?.role === "admin";
  const rows = (result?.items ?? []).filter((item) => active.has(item.productId)
    && (!reserved || item.reserved > 0) && (!low || item.health !== "healthy"));
  const term = search.toLowerCase();
  const matching = rows.filter((item) => (!warehouse || item.warehouse === warehouse)
    && [item.productName, item.sku].some((value) => value.toLowerCase().includes(term)));
  const count = usePagination(matching, JSON.stringify([term, warehouse]));
  const lastColumn = reserved ? "Reserved units" : low ? "Reorder level" : "Stock value at cost";
  return <section className="card overflow-hidden">
    {toolbar}
    {!result?.items || !hydrated ? <InventoryTableStatus error={result?.error ?? ""} onRetry={() => { setResult(undefined); setAttempt((n) => n + 1); }} />
      : !matching.length ? <div className="p-4"><EmptyState title={search || warehouse ? "No matching stock" : reserved ? "No reserved stock" : low ? "No low-stock alerts" : "No stock to value"} /></div>
        : <>
          {!reserved && !low && <p className="border-b border-line p-4 text-sm font-semibold">
            Total inventory value {currency(rows.reduce((sum, item) => sum + item.onHand * (active.get(item.productId)?.cost ?? 0), 0))}
          </p>}
          <InventoryTable headers={["Product", "SKU", "Warehouse", "On hand", lastColumn, ...(canEditStock ? ["Actions"] : [])]}>
            {count.items.map((item) => <tr key={item.productId}>
              <td><Link className="font-semibold text-forest hover:underline" href={`/inventory?search=${encodeURIComponent(item.sku)}`}>{item.productName}</Link></td>
              <td>{item.sku}</td><td>{item.warehouse}</td><td className="tabular-nums">{units.format(item.onHand)}</td>
              <td className="tabular-nums">{reserved ? units.format(item.reserved) : low
                ? units.format(item.reorderLevel) : currency(item.onHand * (active.get(item.productId)?.cost ?? 0))}</td>
              {canEditStock && <td><StockActions product={{ id: item.productId, name: item.productName, stock: item.onHand, warehouse: item.warehouse }} /></td>}
            </tr>)}
          </InventoryTable>
          <Pagination label="Stock pages" {...count} summary={<>Showing {count.start}&ndash;{count.end} of {count.total} stock items</>} />
        </>}
  </section>;
}

function QuarantineTable({ toolbar, search }: { toolbar: ReactNode; search: string }) {
  const { user } = useCrm();
  const isAdmin = user?.role === "admin";
  const [result, setResult] = useState<{ returns?: ProductReturn[]; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    listProductReturns(controller.signal).then(
      (returns) => { if (!controller.signal.aborted) setResult({ returns }); },
      (reason) => { if (!controller.signal.aborted) setResult({ error: errorText(reason) }); },
    );
    return () => controller.abort();
  }, [attempt]);
  const items = (result?.returns ?? [])
    .filter((item) => item.kind === "customer" && item.stockStatus === productReturnStockStatuses.customer[1])
    .flatMap((item) => item.lines.map((line) => ({ item, line })))
    .filter(({ item, line }) => [line.productName, line.sku, line.batch, `RET-${String(item.number).padStart(3, "0")}`]
      .some((value) => value.toLowerCase().includes(search.toLowerCase())));
  const count = usePagination(items, search);
  return <section className="card overflow-hidden">
    {toolbar}
    <p className="border-b border-line p-4 text-sm text-muted">Customer returns received and currently on hold. <Link className="font-semibold text-forest underline" href="/inventory/warehouses?section=received">View received PO stock</Link></p>
    {!result?.returns ? <InventoryTableStatus error={result?.error ?? ""} onRetry={() => { setResult(undefined); setAttempt((n) => n + 1); }} />
      : !items.length ? <div className="p-4"><EmptyState title={search ? "No matching stock on hold" : "No received returns on hold"} /></div>
        : <>
          <InventoryTable headers={["Return", "Product", "SKU", "Batch", "Warehouse", "Units on hold", ...(isAdmin ? ["Actions"] : [])]}>
            {count.items.map(({ item, line }) => <tr key={line.id}>
              <td>RET-{String(item.number).padStart(3, "0")}</td><td className="font-semibold">{line.productName}</td>
              <td>{line.sku}</td><td>{line.batch || "—"}</td><td>{item.warehouse}</td><td className="tabular-nums">{units.format(line.quantity)}</td>
              {isAdmin && <td><ReturnAdminActions record={item} onSaved={(saved) =>
                setResult((current) => ({ returns: current?.returns?.map((record) => record.id === saved.id ? saved : record) }))}
                onDeleted={() => setResult((current) => ({ returns: current?.returns?.filter(({ id }) => id !== item.id) }))} /></td>}
            </tr>)}
          </InventoryTable>
          <Pagination label="Quarantine stock pages" {...count} summary={<>Showing {count.start}&ndash;{count.end} of {count.total} stock items</>} />
        </>}
  </section>;
}
