"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { inventoryStockSections } from "@herbal/config";
import { currency, formatDate } from "@herbal/shared";
import { productReturnStockStatuses, type InventoryMovement, type Paginated, type ProductReturn, type StockItem } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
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

export function InventoryStockSection({ section }: { section: StockSection }) {
  const { user, state } = useCrm();
  const [receiving, setReceiving] = useState(false);
  const productIds = new Set(state.products.filter(({ status }) => status !== "archived").map(({ id }) => id));
  const title = inventoryStockSections[section];
  const movementType = movementTypes[section as keyof typeof movementTypes];
  const movementView = Boolean(movementType) || section === "stock-movements";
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
    {movementView ? <MovementTable type={movementType} />
      : section === "quarantine-stock" ? <QuarantineTable />
        : <StockTable section={section} />}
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

function MovementTable({ type }: { type?: InventoryMovement["type"] }) {
  const { state: { products, movements }, user } = useCrm();
  const isAdmin = user?.role === "admin";
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ page: number; data?: Paginated<InventoryMovement>; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    listStockMovements(page, type, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResponse({ page, data }); },
      (reason) => { if (!controller.signal.aborted) setResponse({ page, error: errorText(reason) }); },
    );
    return () => controller.abort();
  }, [page, type, movements, attempt]);

  const current = response?.page === page ? response : undefined;
  const data = current?.data;
  const names = new Map(products.map(({ id, name }) => [id, name]));
  const showPaginationBelowTable = type === "in" || type === "out";
  const start = data ? (page - 1) * data.pageSize + 1 : 0;
  const end = data ? Math.min(page * data.pageSize, data.total) : 0;
  const pagination = data && data.total > 0 && (
    <Pagination label={type === "in" ? "Stock In pages" : type === "out" ? "Stock Out pages" : "Stock movement pages"}
      page={page} pageCount={Math.ceil(data.total / data.pageSize)} onPageChange={setPage}
      start={start} end={end} total={data.total}
      summary={showPaginationBelowTable ? `Showing ${start}–${end} of ${data.total} stock entries` : undefined} />
  );
  return <><section className="card overflow-hidden">
    {!data ? <InventoryTableStatus error={current?.error ?? ""} onRetry={() => { setResponse(undefined); setAttempt((n) => n + 1); }} />
      : data.total === 0 ? <EmptyState title="No stock movements recorded in this view" />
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
          {!showPaginationBelowTable && pagination}
        </>}
  </section>
    {showPaginationBelowTable && pagination}
  </>;
}

function StockTable({ section }: { section: StockSection }) {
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
  const count = usePagination(rows);
  const lastColumn = reserved ? "Reserved units" : low ? "Reorder level" : "Stock value at cost";
  return <section className="card overflow-hidden">
    {!result?.items || !hydrated ? <InventoryTableStatus error={result?.error ?? ""} onRetry={() => { setResult(undefined); setAttempt((n) => n + 1); }} />
      : !rows.length ? <EmptyState title={reserved ? "No reserved stock" : low ? "No low-stock alerts" : "No stock to value"} />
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
          <Pagination label="Stock pages" {...count} />
        </>}
  </section>;
}

function QuarantineTable() {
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
    .flatMap((item) => item.lines.map((line) => ({ item, line })));
  const count = usePagination(items);
  return <section className="card overflow-hidden">
    <p className="border-b border-line p-4 text-sm text-muted">Customer returns received and currently on hold.</p>
    {!result?.returns ? <InventoryTableStatus error={result?.error ?? ""} onRetry={() => { setResult(undefined); setAttempt((n) => n + 1); }} />
      : !items.length ? <EmptyState title="No received returns on hold" />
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
          <Pagination label="Quarantine stock pages" {...count} />
        </>}
  </section>;
}
