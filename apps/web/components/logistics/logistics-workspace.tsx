"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { logisticsSections } from "@herbal/config";
import { currency, formatDate, number as formatNumber } from "@herbal/shared";
import type { Order, ProductReturn } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { listProductReturns } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export type LogisticsSection = keyof typeof logisticsSections;

type LogisticsData = { returns: ProductReturn[] };

type Cell = { key: string; content: ReactNode };
type Row = { key: string; cells: Cell[] };

const cell = (key: string, content: ReactNode): Cell => ({ key, content });
const text = (value: string | null | undefined) => value?.trim() || "—";
const dateText = (value: string | null | undefined) => value
  ? formatDate(value.includes("T") ? value : `${value}T00:00:00`)
  : "—";
const returnNumber = (number: number) => `RET-${String(number).padStart(3, "0")}`;
const unitsOnOrder = (order: Order) => order.items.reduce((total, item) => total + item.quantity, 0);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not load logistics records.";

const descriptions: Record<LogisticsSection, string> = {
  dispatch: "Confirmed and packed sales orders waiting to leave the warehouse.",
  challans: "Delivery challans prepared for packed, shipped and delivered orders.",
  shipments: "Orders handed to transport, with destination and delivery expectation.",
  transporters: "Transporter directory. No transporter records are configured yet.",
  tracking: "In-transit and delivered orders tracked against their expected delivery dates.",
  pod: "Delivered orders and their proof-of-delivery status.",
  "sales-returns": "Customer returns received against dispatched sales orders.",
};

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return <div className="card min-w-0 p-4">
    <p className="eyebrow">{label}</p>
    <p className="display mt-2 text-2xl leading-none text-ink tabular">{value}</p>
  </div>;
}

function orderLink(order: Order) {
  return <Link href={`/orders/${order.id}`} className="whitespace-nowrap font-semibold text-forest hover:underline">
    {order.number}
  </Link>;
}

export function LogisticsWorkspace({ section }: { section: LogisticsSection }) {
  const router = useRouter();
  const { state, hydrated } = useCrm();
  const [data, setData] = useState<LogisticsData>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listProductReturns(controller.signal).then(
      (returns) => {
        if (controller.signal.aborted) return;
        setData({ returns });
        setNow(Date.now());
        setError("");
      },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const orders = state.orders;
  const returns = data?.returns ?? [];
  const term = search.trim().toLowerCase();
  const matches = (...fields: Array<string | null | undefined>) =>
    !term || fields.some((field) => field?.toLowerCase().includes(term));

  const dispatchOrders = orders.filter((order) => ["confirmed", "packed"].includes(order.status));
  const challanOrders = orders.filter((order) => ["packed", "shipped", "delivered"].includes(order.status));
  const shipmentOrders = orders.filter((order) => ["shipped", "delivered"].includes(order.status));
  const deliveredOrders = orders.filter((order) => order.status === "delivered");
  const customerReturns = returns.filter((record) => record.kind === "customer");

  const counts: Record<LogisticsSection, number> = {
    dispatch: dispatchOrders.length,
    challans: challanOrders.length,
    shipments: shipmentOrders.length,
    transporters: 0,
    tracking: shipmentOrders.length,
    pod: deliveredOrders.length,
    "sales-returns": customerReturns.length,
  };

  const loading = !data || !hydrated;
  let headers: string[] = [];
  let rows: Row[] = [];
  let stats: Array<{ label: string; value: ReactNode }> = [];
  let placeholder = "Search logistics records…";
  let empty = "No logistics records yet";

  if (section === "dispatch") {
    const visible = dispatchOrders.filter((order) => matches(
      order.number, order.customerName, order.city, order.status,
    ));
    placeholder = "Search orders, customers or destinations…";
    empty = dispatchOrders.length ? "No dispatch orders match your search" : "No orders waiting to dispatch";
    stats = [
      { label: "Ready to dispatch", value: formatNumber(dispatchOrders.filter((order) => order.status === "packed").length) },
      { label: "Awaiting pack", value: formatNumber(dispatchOrders.filter((order) => order.status === "confirmed").length) },
      { label: "Units to dispatch", value: formatNumber(dispatchOrders.reduce((total, order) => total + unitsOnOrder(order), 0)) },
    ];
    headers = ["Order", "Customer", "Destination", "Items", "Order value", "Expected dispatch", "Status"];
    rows = visible.map((order) => ({
      key: order.id,
      cells: [
        cell("order", orderLink(order)),
        cell("customer", order.customerName),
        cell("destination", order.city),
        cell("items", formatNumber(unitsOnOrder(order))),
        cell("value", currency(order.total)),
        cell("expected", dateText(order.expectedAt)),
        cell("status", <span className="chip bg-paper text-ink">{order.status === "packed" ? "Packed" : "Confirmed"}</span>),
      ],
    }));
  } else if (section === "challans") {
    const visible = challanOrders.filter((order) => matches(
      order.number, order.customerName, order.city, order.status,
    ));
    placeholder = "Search challans, orders or customers…";
    empty = challanOrders.length ? "No delivery challans match your search" : "No delivery challans prepared yet";
    stats = [
      { label: "Challans", value: formatNumber(challanOrders.length) },
      { label: "In transit", value: formatNumber(challanOrders.filter((order) => order.status === "shipped").length) },
      { label: "Delivered", value: formatNumber(challanOrders.filter((order) => order.status === "delivered").length) },
    ];
    headers = ["Challan", "Order", "Customer", "Destination", "Items", "Value", "Prepared on", "Status"];
    rows = visible.map((order) => {
      const status = order.status === "packed" ? "Ready" : order.status === "shipped" ? "In transit" : "Delivered";
      return {
        key: order.id,
        cells: [
          cell("challan", <span className="whitespace-nowrap font-semibold text-ink">{`DC-${order.number}`}</span>),
          cell("order", orderLink(order)),
          cell("customer", order.customerName),
          cell("destination", order.city),
          cell("items", formatNumber(unitsOnOrder(order))),
          cell("value", currency(order.total)),
          cell("prepared", dateText(order.createdAt)),
          cell("status", <span className="chip bg-paper text-ink">{status}</span>),
        ],
      };
    });
  } else if (section === "shipments") {
    const visible = shipmentOrders.filter((order) => matches(
      order.number, order.customerName, order.city, order.status,
    ));
    placeholder = "Search shipments, orders or destinations…";
    empty = shipmentOrders.length ? "No shipments match your search" : "No shipments recorded yet";
    stats = [
      { label: "Shipments", value: formatNumber(shipmentOrders.length) },
      { label: "In transit", value: formatNumber(shipmentOrders.filter((order) => order.status === "shipped").length) },
      { label: "Delivered", value: formatNumber(deliveredOrders.length) },
    ];
    headers = ["Shipment", "Order", "Customer", "Destination", "Items", "Value", "Expected delivery", "Transporter", "Status"];
    rows = visible.map((order) => ({
      key: order.id,
      cells: [
        cell("shipment", <span className="whitespace-nowrap font-semibold text-ink">{`SHP-${order.number}`}</span>),
        cell("order", orderLink(order)),
        cell("customer", order.customerName),
        cell("destination", order.city),
        cell("items", formatNumber(unitsOnOrder(order))),
        cell("value", currency(order.total)),
        cell("expected", dateText(order.expectedAt)),
        cell("transporter", <span className="chip bg-amber-50 text-amber-800">Unassigned</span>),
        cell("status", <span className="chip bg-paper text-ink">{order.status === "delivered" ? "Delivered" : "In transit"}</span>),
      ],
    }));
  } else if (section === "transporters") {
    placeholder = "Search transporters…";
    empty = "No transporters configured yet";
    stats = [
      { label: "Transporters", value: "0" },
      { label: "Unassigned shipments", value: formatNumber(shipmentOrders.length) },
      { label: "Delivered", value: formatNumber(deliveredOrders.length) },
    ];
    headers = ["Transporter", "Contact", "Phone", "Active shipments"];
    rows = [];
  } else if (section === "tracking") {
    const visible = shipmentOrders.filter((order) => matches(
      order.number, order.customerName, order.city, order.status, order.paymentStatus,
    ));
    placeholder = "Search orders, customers or destinations…";
    empty = shipmentOrders.length ? "No tracking records match your search" : "No orders in transit yet";
    const overdue = shipmentOrders.filter((order) => order.status !== "delivered" && Date.parse(order.expectedAt) < now);
    stats = [
      { label: "In transit", value: formatNumber(shipmentOrders.filter((order) => order.status === "shipped").length) },
      { label: "Delivered", value: formatNumber(deliveredOrders.length) },
      { label: "Overdue", value: formatNumber(overdue.length) },
    ];
    headers = ["Order", "Customer", "Destination", "Current stage", "Expected delivery", "Payment", "Tracking reference", "Attention"];
    rows = visible.map((order) => {
      const isOverdue = order.status !== "delivered" && Date.parse(order.expectedAt) < now;
      return {
        key: order.id,
        cells: [
          cell("order", orderLink(order)),
          cell("customer", order.customerName),
          cell("destination", order.city),
          cell("stage", order.status === "delivered" ? "Delivered" : "In transit"),
          cell("expected", dateText(order.expectedAt)),
          cell("payment", <span className="chip bg-paper text-ink">{order.paymentStatus}</span>),
          cell("tracking", <span className="text-muted">Not recorded</span>),
          cell("attention", isOverdue
            ? <span className="chip bg-red-50 text-red-700">Overdue</span>
            : <span className="chip bg-mint text-forest">{order.status === "delivered" ? "Complete" : "On track"}</span>),
        ],
      };
    });
  } else if (section === "pod") {
    const visible = deliveredOrders.filter((order) => matches(
      order.number, order.customerName, order.city, order.paymentStatus,
    ));
    placeholder = "Search delivered orders or customers…";
    empty = deliveredOrders.length ? "No delivered orders match your search" : "No delivered orders yet";
    const paid = deliveredOrders.filter((order) => order.paymentStatus === "paid");
    stats = [
      { label: "Delivered", value: formatNumber(deliveredOrders.length) },
      { label: "Proof pending", value: formatNumber(deliveredOrders.length) },
      { label: "Paid", value: formatNumber(paid.length) },
    ];
    headers = ["Order", "Customer", "Destination", "Expected delivery", "Payment", "Proof status"];
    rows = visible.map((order) => ({
      key: order.id,
      cells: [
        cell("order", orderLink(order)),
        cell("customer", order.customerName),
        cell("destination", order.city),
        cell("expected", dateText(order.expectedAt)),
        cell("payment", <span className="chip bg-paper text-ink">{order.paymentStatus}</span>),
        cell("proof", <span className="chip bg-amber-50 text-amber-800">Awaiting proof</span>),
      ],
    }));
  } else {
    const visible = customerReturns.filter((record) => matches(
      returnNumber(record.number), record.party, record.originalDocument, record.warehouse,
      record.stockStatus, record.creditStatus, record.reference,
    ));
    placeholder = "Search returns, customers or documents…";
    empty = customerReturns.length ? "No sales returns match your search" : "No sales returns recorded yet";
    const units = customerReturns.reduce((total, record) => total + record.lines.reduce((sum, line) => sum + line.quantity, 0), 0);
    stats = [
      { label: "Sales returns", value: formatNumber(customerReturns.length) },
      { label: "Units returned", value: formatNumber(units) },
      { label: "Credit pending", value: formatNumber(customerReturns.filter((record) => record.creditStatus === "Pending").length) },
    ];
    headers = ["Return", "Date", "Customer", "Original document", "Warehouse", "Lines", "Units", "Stock status", "Credit status"];
    rows = visible.map((record) => ({
      key: record.id,
      cells: [
        cell("return", <span className="whitespace-nowrap font-semibold text-ink">{returnNumber(record.number)}</span>),
        cell("date", dateText(record.returnedOn)),
        cell("customer", record.party),
        cell("document", text(record.linkedDocumentLabel ?? record.originalDocument)),
        cell("warehouse", record.warehouse),
        cell("lines", formatNumber(record.lines.length)),
        cell("units", formatNumber(record.lines.reduce((sum, line) => sum + line.quantity, 0))),
        cell("stock", <span className="chip bg-paper text-ink">{record.stockStatus}</span>),
        cell("credit", <span className={`chip ${record.creditStatus === "Pending" ? "bg-amber-50 text-amber-800" : "bg-mint text-forest"}`}>
          {record.creditStatus}
        </span>),
      ],
    }));
  }

  const pagination = usePagination(rows, `${section}:${term}`);
  const title = logisticsSections[section];
  const tabs = (Object.entries(logisticsSections) as Array<[LogisticsSection, string]>).map(([id, label]) => ({
    id, label, count: loading ? undefined : counts[id],
  }));

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP / Logistics" title={title} description={descriptions[section]} />
    <Tabs items={tabs} value={section} layoutId="logistics-section-tabs"
      onChange={(next) => { setSearch(""); router.push(`/logistics/${next}`); }} />
    {!loading && <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">{stats.map((stat) => <Stat key={stat.label} {...stat} />)}</dl>}
    <section className="card overflow-hidden" aria-label={title}>
      <div className="border-b border-line/70 bg-paper/40 p-4">
        <div className="relative w-full sm:w-80">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input aria-label={`Search ${title}`} className="input pl-9 text-xs" value={search}
            onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} />
        </div>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Retry</button>
      </div> : loading ? <p role="status" className="p-4 text-sm text-muted">Loading logistics records…</p>
        : !rows.length ? <div className="p-4"><EmptyState title={empty} /></div>
          : <>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[52rem]">
                <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
                <tbody>{pagination.items.map((row) => <tr key={row.key}>
                  {row.cells.map((item) => <td key={item.key}>{item.content}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
            <Pagination label={`${title} pages`} {...pagination} />
          </>}
    </section>
  </div>;
}
