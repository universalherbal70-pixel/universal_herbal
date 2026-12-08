"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { customerTypeLabels, type Customer, type Order, type Product, type PurchaseOrder, type SampleRequest, type StockItem } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { listPurchaseOrders, listSampleRequests, listStockLevels } from "@/lib/api";
import { businessReports, type BusinessReportKind } from "@/lib/report-navigation";
import { useCrm } from "@/lib/crm-store";
import { downloadCsv } from "@/lib/utils";
import { warehouseLocation } from "@/lib/warehouses";

type Value = string | number | null;
type Column = { label: string; format?: "currency" | "percent" };
type Row = { id: string; values: Value[] };
type Report = { columns: Column[]; rows: Row[] };
interface ReportSources {
  orders: Order[];
  products: Product[];
  customers: Customer[];
  stock?: StockItem[];
  purchases?: PurchaseOrder[];
  samples?: SampleRequest[];
}

const labels = (...names: string[]) => names.map((label) => ({ label }));
const money = (label: string): Column => ({ label, format: "currency" });
const rate = (label: string): Column => ({ label, format: "percent" });
const dateOnly = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : null;
const percentFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const numberFormat = new Intl.NumberFormat("en-IN");
const descriptions: Record<BusinessReportKind, string> = {
  sales: "Sales orders, payment status, and order totals.",
  products: "Catalogue stock and merchandise sales from delivered orders.",
  customers: "Customer segments, order counts, and recorded lifetime value.",
  inventory: "On-hand quantities, reservations, and reorder levels by product and warehouse.",
  purchases: "Purchase orders, supplier totals, approvals, and quantities received.",
  "sample-conversion": "Track how many sample requests converted, grouped by product.",
  profitability: "Estimated merchandise profit on delivered orders using the current catalogue cost. Estimates exclude discounts, tax, shipping, and overhead. Products without a positive recorded cost show no estimate.",
};

const sourceLinks: Record<BusinessReportKind, { href: string; label: string }> = {
  sales: { href: "/orders", label: "Sales orders" },
  products: { href: "/products", label: "Product catalogue" },
  customers: { href: "/customers", label: "Customers" },
  inventory: { href: "/inventory", label: "Inventory" },
  purchases: { href: "/inventory/purchase-orders", label: "Purchase orders" },
  "sample-conversion": { href: "/samples", label: "Sample requests" },
  profitability: { href: "/product-management/pricing", label: "Product pricing" },
};

function deliveredProducts(orders: Order[]) {
  const totals = new Map<string, { name: string; sku: string; units: number; sales: number }>();
  for (const order of orders) {
    if (order.status !== "delivered") continue;
    for (const line of order.items) {
      const value = totals.get(line.productId) ?? { name: line.name, sku: line.sku, units: 0, sales: 0 };
      value.units += line.quantity;
      value.sales += line.quantity * line.unitPrice;
      totals.set(line.productId, value);
    }
  }
  return totals;
}

function conversionRows(samples: SampleRequest[]): Row[] {
  const totals = new Map<string, { name: string; sku: string; total: number; Pending: number; Converted: number; Rejected: number }>();
  for (const sample of samples) {
    const value = totals.get(sample.productId) ?? {
      name: sample.productName, sku: sample.productSku, total: 0, Pending: 0, Converted: 0, Rejected: 0,
    };
    value.total += 1;
    value[sample.conversionStatus] += 1;
    totals.set(sample.productId, value);
  }
  return [...totals].sort(([, a], [, b]) => b.total - a.total || a.name.localeCompare(b.name))
    .map(([id, row]) => ({ id, values: [row.name, row.sku, row.total, row.Pending, row.Converted, row.Rejected, row.Converted / row.total * 100] }));
}

function buildReport(kind: BusinessReportKind, sources: ReportSources): Report {
  switch (kind) {
    case "sales":
      return {
        columns: [...labels("Order", "Date", "Customer", "Order status", "Payment status"), money("Order total (INR)")],
        rows: sources.orders.map((order) => ({ id: order.id, values: [
          order.number, formatDate(order.createdAt), order.customerName, order.status, order.paymentStatus, order.total,
        ] })),
      };
    case "products": {
      const delivered = deliveredProducts(sources.orders);
      return {
        columns: [...labels("Product", "SKU", "Category", "Units delivered"), money("Merchandise sales (INR)"), ...labels("On hand")],
        rows: sources.products.map((product) => ({
          id: product.id, values: [
            product.name, product.sku, product.category, delivered.get(product.id)?.units ?? 0,
            delivered.get(product.id)?.sales ?? 0, product.stock,
          ],
        })),
      };
    }
    case "customers":
      return {
        columns: [...labels("Customer", "Company", "Segment", "Status", "Orders"), money("Lifetime value (INR)")],
        rows: sources.customers.map((customer) => ({ id: customer.id, values: [
          customer.name, customer.company ?? null, customerTypeLabels[customer.type] ?? customer.type,
          customer.status, customer.ordersCount, customer.lifetimeValue,
        ] })),
      };
    case "inventory":
      return {
        columns: labels("Product", "SKU", "Warehouse", "On hand", "Reserved", "Reorder level", "Stock health"),
        rows: (sources.stock ?? []).map((stock) => ({ id: `${stock.productId}:${stock.warehouse}`, values: [
          stock.productName, stock.sku, warehouseLocation(stock.warehouse), stock.onHand, stock.reserved,
          stock.reorderLevel, stock.health,
        ] })),
      };
    case "purchases":
      return {
        columns: [...labels("Purchase order", "Supplier", "Status", "Approval", "Expected date", "Ordered units", "Received units"), money("Order total (INR)")],
        rows: (sources.purchases ?? []).map((order) => ({ id: order.id, values: [
          order.number, order.supplier, order.status,
          order.approvedAt ? "Approved" : order.status === "ordered" ? "Awaiting approval" : "Not submitted",
          dateOnly(order.expectedOn), order.items.reduce((total, line) => total + line.quantity, 0),
          order.items.reduce((total, line) => total + (line.receivedQuantity ?? 0), 0), order.total,
        ] })),
      };
    case "sample-conversion":
      return {
        columns: [...labels("Product", "SKU", "Sample requests", "Pending", "Converted", "Rejected"), rate("Conversion rate (%)")],
        rows: conversionRows(sources.samples ?? []),
      };
    case "profitability": {
      const products = new Map(sources.products.map((product) => [product.id, product]));
      const rows = [...deliveredProducts(sources.orders)].map(([id, item]) => {
        const cost = products.get(id)?.cost ?? 0;
        const totalCost = cost > 0 ? cost * item.units : null;
        const profit = totalCost === null ? null : item.sales - totalCost;
        return { id, values: [
          item.name, item.sku, item.units, item.sales, totalCost, profit,
          profit !== null && item.sales > 0 ? profit / item.sales * 100 : null,
        ] };
      });
      return {
        columns: [...labels("Product", "SKU", "Units delivered"), money("Merchandise sales (INR)"),
          money("Estimated cost (INR)"), money("Estimated gross profit (INR)"), rate("Estimated margin (%)")],
        rows,
      };
    }
  }
}

type RemoteSources = Pick<ReportSources, "stock" | "purchases" | "samples">;

function fetchReport(kind: BusinessReportKind, signal: AbortSignal): Promise<RemoteSources> | undefined {
  if (kind === "inventory") return listStockLevels(signal).then(({ items }) => ({ stock: items }));
  if (kind === "purchases") return listPurchaseOrders(signal).then((purchases) => ({ purchases }));
  if (kind === "sample-conversion") return listSampleRequests(signal).then((samples) => ({ samples }));
  return undefined;
}

function display(value: Value, column: Column) {
  if (value === null) return "-";
  if (typeof value === "string") return value;
  if (column.format === "currency") return currency(value);
  if (column.format === "percent") return `${percentFormat.format(value)}%`;
  return numberFormat.format(value);
}

export function BusinessReport({ kind }: { kind: BusinessReportKind }) {
  const { state, hydrated, error: workspaceError } = useCrm();
  const [remote, setRemote] = useState<RemoteSources>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const needsRemote = kind === "inventory" || kind === "purchases" || kind === "sample-conversion";
  const ready = needsRemote ? !!remote : hydrated;
  const report = buildReport(kind, { orders: state.orders, products: state.products, customers: state.customers, ...remote });
  const term = search.trim().toLowerCase();
  const rows = report.rows.filter((row) => !term || row.values.some((value) =>
    value !== null && String(value).toLowerCase().includes(term)));
  const pagination = usePagination(rows, term);
  const title = businessReports[kind];
  const source = sourceLinks[kind];

  useEffect(() => {
    const controller = new AbortController();
    fetchReport(kind, controller.signal)?.then(
      (data) => { if (!controller.signal.aborted) setRemote(data); },
      (cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load this report."); },
    );
    return () => controller.abort();
  }, [attempt, kind]);

  function exportReport() {
    const safe = (value: Value) => typeof value === "string" && /^(?:[\s]*[=+@-]|[\t\r\n])/.test(value) ? `'${value}` : value;
    downloadCsv(`report-${kind}.csv`, report.columns.map((column) => column.label), rows.map((row) => row.values.map(safe)));
  }

  const loadError = error || (!needsRemote && !report.rows.length ? workspaceError : null);
  return <div className="space-y-5">
    <PageHeader eyebrow="Reports & Analytics" title={title} description={descriptions[kind]}
      actions={<>
        <Link className="btn-secondary" href={source.href}>{source.label}</Link>
        <button type="button" className="btn-primary" disabled={!ready || !rows.length} onClick={exportReport}>
          <Download aria-hidden="true" className="size-4" /> Export CSV
        </button>
      </>} />
    <section className="card overflow-hidden" aria-label={title}>
      <div className="border-b border-line p-4">
        <label className="relative block max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" aria-label="Search report rows" placeholder="Search report" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>
      {loadError ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{loadError}</p>
        {needsRemote && <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>}
      </div> : !ready ? <p className="p-4 text-sm text-muted" role="status">Loading report...</p> : !rows.length
        ? <div className="p-4"><EmptyState title={term ? "No matching records" : "No report records yet"} /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[680px]">
              <thead><tr>{report.columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map(({ id, values }) => <tr key={id}>
                {values.map((value, index) => <td key={report.columns[index].label}
                  className={typeof value === "number" ? "whitespace-nowrap tabular" : undefined}>{display(value, report.columns[index])}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <Pagination label={`${title} pages`} {...pagination} />
        </>}
    </section>
  </div>;
}
