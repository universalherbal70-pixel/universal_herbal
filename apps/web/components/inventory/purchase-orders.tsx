"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Download, IndianRupee, Package, Plus, Search, Truck } from "lucide-react";
import { currency, formatDate, initialsOf } from "@herbal/shared";
import type { PurchaseOrder, PurchaseOrderStatus } from "@herbal/types";
import { PurchaseOrderForm } from "@/components/inventory/purchase-order-form";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { approveFinancePurchaseOrder, listPurchaseOrders } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { downloadCsv } from "@/lib/utils";

const labels: Record<PurchaseOrderStatus, string> = { draft: "Draft", ordered: "Ordered" };
const expectedDate = (date: string | null) => date ? formatDate(`${date}T00:00:00`) : "—";

export function PurchaseOrders({ approvalQueue = false, heading }: { approvalQueue?: boolean; heading?: string }) {
  const { state, user, hydrated } = useCrm();
  const { toast } = useToast();
  const [orders, setOrders] = useState<PurchaseOrder[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | PurchaseOrderStatus>("all");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<PurchaseOrder | null>(null);
  const [approving, setApproving] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const userId = user?.id;

  async function approve(order: PurchaseOrder) {
    setApproving(true);
    setApprovalError("");
    try {
      const { approvedAt } = await approveFinancePurchaseOrder(order.id);
      setOrders((current) => current?.map((item) => item.id === order.id ? { ...item, approvedAt } : item) ?? null);
      setSelected((current) => current?.id === order.id ? { ...current, approvedAt } : current);
    } catch (cause) {
      setApprovalError(cause instanceof Error ? cause.message : "Could not approve the purchase order.");
    } finally {
      setApproving(false);
    }
  }
  const canCreate = hydrated && user?.role === "admin" && orders !== null;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    listPurchaseOrders(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setOrders(result); },
      (cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load purchase orders."); },
    );
    return () => controller.abort();
  }, [userId, attempt]);

  const records = (orders ?? []).filter((order) => !approvalQueue || (order.status === "ordered" && !order.approvedAt));
  const term = search.trim().toLowerCase();
  const filtered = records.filter((order) =>
    (status === "all" || order.status === status) &&
    [order.number, order.supplier, ...order.items.flatMap((item) => [item.name, item.sku])]
      .some((value) => value.toLowerCase().includes(term)),
  );
  const pagination = usePagination(filtered, JSON.stringify([search, status]));
  const drafts = records.filter((order) => order.status === "draft").length;
  const ordered = records.length - drafts;
  const value = records.reduce((sum, order) => sum + order.total, 0);

  function exportOrders() {
    downloadCsv("purchase-orders.csv", ["Order", "Supplier", "Status", "Items", "Expected", "Total", "Created"],
      filtered.map((order) => [order.number, order.supplier, labels[order.status], order.items.length, order.expectedOn ?? "", order.total, order.createdAt]));
    toast({ title: "Purchase orders exported", description: `${filtered.length} records saved as CSV.` });
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Inventory / Orders" title={heading ?? (approvalQueue ? "Purchase Approvals" : "Purchase Orders")}
        description={approvalQueue ? "Review purchase orders awaiting approval." : "Manage supplier orders and track expected deliveries."}
        actions={<>
          <button type="button" className="btn-secondary" disabled={!filtered.length} onClick={exportOrders}>
            <Download className="size-3.5" /> Export
          </button>
          {!approvalQueue && user?.role === "admin" && (
            <button type="button" className="btn-primary" disabled={!canCreate} onClick={() => setCreating(true)}>
              <Plus className="size-3.5" /> New Purchase Order
            </button>
          )}
        </>} />

      {!approvalQueue && <dl className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Total orders", value: records.length, hint: "All suppliers", icon: Package, color: "bg-mint text-forest" },
          { label: "Order value", value: currency(value, true), hint: "All purchase orders", icon: IndianRupee, color: "bg-sky/15 text-sky" },
          { label: "Drafts", value: drafts, hint: "Orders in preparation", icon: CalendarDays, color: "bg-clay/10 text-clay" },
          { label: "Ordered", value: ordered, hint: "Orders placed with suppliers", icon: Truck, color: "bg-gold-soft text-forest" },
        ].map(({ label, value: stat, hint, icon: Icon, color }) => (
          <div key={label} className="card min-w-0 p-4 sm:p-5">
            <dt className="flex items-center justify-between gap-2">
              <span className="eyebrow">{label}</span>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full ${color}`}><Icon aria-hidden="true" className="size-4" /></span>
            </dt>
            <dd className="display mt-2 break-words text-[25px] leading-none text-ink tabular">{orders ? stat : "—"}</dd>
            <dd className="mt-1.5 text-[10.5px] text-muted">{hint}</dd>
          </div>
        ))}
      </dl>}

      <section className="card overflow-hidden" aria-label="Purchase order list">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          {!approvalQueue && <Tabs items={[
            { id: "all", label: "All", count: records.length },
            { id: "draft", label: labels.draft, count: drafts },
            { id: "ordered", label: labels.ordered, count: ordered },
          ]} value={status} onChange={(item) => setStatus(item as typeof status)} layoutId="purchase-order-status-tabs" />}
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input aria-label="Search purchase orders" className="input pl-9 text-xs" value={search}
              onChange={(event) => setSearch(event.target.value)} placeholder="Search order, supplier or product…" />
          </div>
        </div>

        {error ? (
          <div className="space-y-3 p-4">
            <p role="alert" className="text-sm text-rose">{error}</p>
            <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry</button>
          </div>
        ) : !orders ? (
          <p role="status" className="p-4 text-sm text-muted">Loading purchase orders…</p>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState title={records.length ? "No matching purchase orders" : approvalQueue ? "No orders awaiting approval" : "No purchase orders yet"}
              description={records.length ? "Try another status or search." : undefined} />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="data-table min-w-[710px]">
                <thead><tr><th>Order</th><th>Supplier</th><th>Order items</th><th>Status</th><th>Expected</th><th className="text-right">Total</th></tr></thead>
                <tbody>{pagination.items.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <button type="button" className="whitespace-nowrap font-bold text-ink hover:text-emerald" onClick={() => setSelected(order)}>{order.number}</button>
                      <p className="mt-0.5 text-[10px] text-muted">{formatDate(order.createdAt)}</p>
                    </td>
                    <td><div className="flex items-center gap-2"><Avatar initials={initialsOf(order.supplier)} name={order.supplier} size="sm" /><span className="font-semibold text-emerald">{order.supplier}</span></div></td>
                    <td><p className="max-w-52 truncate" title={order.items.map((item) => item.name).join(", ")}>{order.items[0]?.name}{order.items.length > 1 && ` +${order.items.length - 1}`}</p></td>
                    <td><PurchaseStatus status={order.status} /></td>
                    <td>{expectedDate(order.expectedOn)}</td>
                    <td className="text-right font-bold tabular">{currency(order.total)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="divide-y divide-line md:hidden">
              {pagination.items.map((order) => (
                <button type="button" key={order.id} className="block w-full space-y-2 p-4 text-left text-xs hover:bg-paper" onClick={() => setSelected(order)}>
                  <span className="flex flex-wrap items-center justify-between gap-2"><strong>{order.number}</strong><PurchaseStatus status={order.status} /></span>
                  <span className="flex flex-wrap justify-between gap-2"><span>{order.supplier}</span><strong>{currency(order.total)}</strong></span>
                  <span className="block text-muted">{order.items.length} {order.items.length === 1 ? "item" : "items"} · Expected {expectedDate(order.expectedOn)}</span>
                </button>
              ))}
            </div>
            <Pagination label="Purchase order pages" {...pagination} summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} matching orders`} />
          </>
        )}
      </section>

      {creating && canCreate && <PurchaseOrderForm products={state.products.filter((product) => product.status === "active")}
        onClose={() => setCreating(false)} onCreated={(order) => {
          setOrders((current) => [order, ...(current ?? [])]);
          setCreating(false);
          setStatus("all");
          setSearch("");
          setSelected(order);
          toast({ title: "Purchase order created", description: order.number });
        }} />}

      {selected && <Modal open onClose={() => { setSelected(null); setApprovalError(""); }} title={selected.number} description={selected.supplier} size="lg"
        footer={user?.role === "admin" && selected.status === "ordered" && !selected.approvedAt &&
          <button type="button" className="btn-primary" disabled={approving} onClick={() => void approve(selected)}>
            {approving ? "Approving…" : "Approve purchase order"}
          </button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <PurchaseStatus status={selected.status} />
            <span>Created {formatDate(selected.createdAt)}</span>
            <span>Expected {expectedDate(selected.expectedOn)}</span>
            {selected.approvedAt && <span>Approved {formatDate(selected.approvedAt)}</span>}
          </div>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="data-table min-w-[420px]">
              <thead><tr><th>Product</th><th>Quantity</th><th>Unit cost</th><th className="text-right">Total</th></tr></thead>
              <tbody>{selected.items.map((item) => (
                <tr key={item.id}>
                  <td className="font-semibold">{item.name}<p className="text-[10px] font-normal text-muted">{item.sku}</p></td>
                  <td>{item.quantity}</td><td>{currency(item.unitCost)}</td>
                  <td className="text-right tabular">{currency(item.quantity * item.unitCost)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="text-right text-sm font-bold">Order total {currency(selected.total)}</p>
          {selected.notes && <div><h3 className="text-xs font-bold">Notes</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted">{selected.notes}</p></div>}
          {approvalError && <p role="alert" className="text-sm text-rose">{approvalError}</p>}
        </div>
      </Modal>}
    </div>
  );
}

function PurchaseStatus({ status }: { status: PurchaseOrderStatus }) {
  return <span className={`chip ${status === "ordered" ? "bg-mint text-forest ring-emerald/20" : "bg-paper-deep text-ink-soft ring-line"}`}>{labels[status]}</span>;
}
