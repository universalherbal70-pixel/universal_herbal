"use client";
import Link from "next/link";
import { PurchaseProgress } from "./purchase-progress";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowUpRight, ClipboardCheck, Download, IndianRupee, Package, Pencil, Plus, Search, Trash2, Truck, X } from "lucide-react";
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
import { approveFinancePurchaseOrder, deletePurchaseOrder, listPurchaseOrders, revokeFinancePurchaseApproval } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { isPurchaseOrderAwaitingApproval as awaitingApproval, isPurchaseOrderDraft } from "@/lib/purchasing-queues";
import { downloadCsv } from "@/lib/utils";

const labels: Record<PurchaseOrderStatus, string> = { draft: "Draft", ordered: "Ordered" };
const expectedDate = (date: string | null) => date ? formatDate(`${date}T00:00:00`) : "—";
function sourceReference(order: PurchaseOrder) {
  const source = order.sourceQuotation;
  if (!source) return "";
  const quotation = `SQ-${String(source.number).padStart(4, "0")}`;
  return source.sourceNumber == null ? quotation : `${quotation} · RFQ-${String(source.sourceNumber).padStart(4, "0")}`;
}

type SearchControl = { value: string; onChange: (value: string) => void };

function PurchaseOrderSearch({ value, onChange }: SearchControl) {
  return <div className="relative w-full sm:w-72">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
    <input type="search" aria-label="Search purchase orders" className="input pl-9 text-xs" value={value}
      onChange={(event) => onChange(event.target.value)} placeholder="Search order, supplier or product…" />
  </div>;
}

export function PurchaseOrders({ approvalQueue = false, heading, embedded = false, initialSearch = "", workflowSearch, onAdvance, renderToolbar, onQueuesChanged }: {
  approvalQueue?: boolean; heading?: string; embedded?: boolean; initialSearch?: string; workflowSearch?: string; onAdvance?: (number: string) => void;
  renderToolbar?: (filters: ReactNode) => ReactNode;
  onQueuesChanged?: () => void;
}) {
  const { state, user, hydrated } = useCrm();
  const { toast } = useToast();
  const [orders, setOrders] = useState<PurchaseOrder[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<"all" | PurchaseOrderStatus>("all");
  const [supplier, setSupplier] = useState("all");
  const [approval, setApproval] = useState("all");
  const [form, setForm] = useState<{ order?: PurchaseOrder }>();
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletePending = useRef(false);
  const [selected, setSelected] = useState<PurchaseOrder | null>(null);
  const [approving, setApproving] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const userId = user?.id;

  async function approve(order: PurchaseOrder) {
    setApproving(true);
    setApprovalError("");
    try {
      const { approvedAt } = await approveFinancePurchaseOrder(order.id);
      onQueuesChanged?.();
      setOrders((current) => current?.map((item) => item.id === order.id ? { ...item, approvedAt } : item) ?? null);
      setSelected((current) => current?.id === order.id ? { ...current, approvedAt } : current);
      onAdvance?.(order.number);
    } catch (cause) {
      setApprovalError(cause instanceof Error ? cause.message : "Could not approve the purchase order.");
    } finally {
      setApproving(false);
    }
  }
  const inWorkflow = workflowSearch !== undefined;
  const isAdmin = user?.role === "admin";
  const canManage = (!approvalQueue || embedded) && hydrated && isAdmin && orders !== null;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    listPurchaseOrders(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setOrders(result); },
      (cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load purchase orders."); },
    );
    return () => controller.abort();
  }, [userId, attempt]);

  const term = (workflowSearch ?? search).trim().toLowerCase();
  const records = (orders ?? []).filter((order) => inWorkflow
      ? (approvalQueue ? awaitingApproval(order) || (term && order.approvedAt) : isPurchaseOrderDraft(order) || term)
      : !approvalQueue || (embedded ? order.status === "ordered" : awaitingApproval(order)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  const suppliers = [...new Set(records.map((order) => order.supplier))].sort((a, b) => a.localeCompare(b));
  const filtered = records.filter((order) =>
    (status === "all" || order.status === status) &&
    (supplier === "all" || order.supplier === supplier) &&
    (approval === "all" || (approval === "pending" ? awaitingApproval(order) : Boolean(order.approvedAt))) &&
    [order.number, order.supplier, order.details?.subject ?? "", sourceReference(order), ...order.items.flatMap((item) => [item.name, item.sku])]
      .some((value) => value.toLowerCase().includes(term)),
  );
  const pagination = usePagination(filtered, JSON.stringify([term, status, supplier, approval]));
  const drafts = records.filter((order) => order.status === "draft").length;
  const ordered = records.length - drafts;
  const value = records.reduce((sum, order) => sum + order.total, 0);
  const pendingApproval = records.filter(awaitingApproval).length;
  const resetFilters = () => { setSearch(""); setStatus("all"); setSupplier("all"); setApproval("all"); };

  async function removeOrder() {
    if (!canManage || !deleteTarget || deletePending.current) return;
    deletePending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      if (deleteTarget.approvedAt) {
        await revokeFinancePurchaseApproval(deleteTarget.id);
        setOrders((current) => current?.map((order) => order.id === deleteTarget.id ? { ...order, approvedAt: null } : order) ?? null);
        toast({ title: "Purchase approval removed", description: deleteTarget.number });
      } else {
        await deletePurchaseOrder(deleteTarget.id);
        setOrders((current) => current?.filter(({ id }) => id !== deleteTarget.id) ?? null);
        toast({ title: "Purchase order deleted", description: deleteTarget.number });
      }
      setDeleteTarget(undefined);
      onQueuesChanged?.();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete the purchase order.");
    } finally {
      deletePending.current = false;
      setDeleting(false);
    }
  }

  function orderActions(order: PurchaseOrder) {
    const noReceipts = !order.items.some((item) => (item.receivedQuantity ?? 0) > 0);
    const canEdit = canManage && !order.approvedAt && noReceipts;
    const canRevoke = canManage && Boolean(order.approvedAt) && !order.shipment?.arrangement && noReceipts;
    return <div className="flex flex-wrap items-center justify-end gap-1 lg:flex-nowrap">
      {inWorkflow && approvalQueue && isAdmin && awaitingApproval(order) && <button type="button" className="btn-primary h-8 whitespace-nowrap rounded-lg px-3 py-0 text-xs shadow-none"
        onClick={() => setSelected(order)}>Review and approve</button>}
      {inWorkflow && !approvalQueue && canEdit && order.status === "draft" && <button type="button" className="btn-primary h-8 whitespace-nowrap rounded-lg px-3 py-0 text-xs shadow-none"
        onClick={() => setForm({ order })}>Review order</button>}
      {canEdit && <>
        <button type="button" title="Edit purchase order" aria-label={`Edit ${order.number}`} className="icon-btn size-8 shrink-0 rounded-lg"
          onClick={() => setForm({ order })}><Pencil aria-hidden="true" className="size-3.5" /></button>
        <button type="button" title="Delete purchase order" aria-label={`Delete ${order.number}`} className="icon-btn size-8 shrink-0 rounded-lg text-clay hover:border-clay/30 hover:bg-clay/10 hover:text-clay"
          onClick={() => { setDeleteError(""); setDeleteTarget(order); }}><Trash2 aria-hidden="true" className="size-3.5" /></button>
      </>}
      {canRevoke && <button type="button" title="Remove approval" aria-label={`Remove approval for ${order.number}`} className="icon-btn size-8 shrink-0 rounded-lg text-clay hover:border-clay/30 hover:bg-clay/10 hover:text-clay"
        onClick={() => { setDeleteError(""); setDeleteTarget(order); }}><Trash2 aria-hidden="true" className="size-3.5" /></button>}
      <button type="button" title="View order" aria-label={`View ${order.number}`} className="icon-btn size-8 shrink-0 rounded-lg"
        onClick={() => setSelected(order)}><ArrowUpRight aria-hidden="true" className="size-3.5" /></button>
    </div>;
  }

  function exportOrders() {
    downloadCsv("purchase-orders.csv", ["Order", "Supplier", "Status", "Items", "Expected", "Total", "Created"],
      filtered.map((order) => [order.number, order.supplier, labels[order.status], order.items.length, order.expectedOn ?? "", order.total, order.createdAt]));
    toast({ title: "Purchase orders exported", description: `${filtered.length} records saved as CSV.` });
  }

  if (form && canManage) {
    return <PurchaseOrderForm key={form.order?.id ?? "new"}
        order={form.order} owner={user?.name} products={state.products.filter((product) => product.status === "active")} embedded={embedded} workflow={inWorkflow}
        onClose={() => setForm(undefined)} onSaved={(order) => {
          setOrders((current) => [order, ...(current ?? []).filter(({ id }) => id !== order.id)]);
          setForm(undefined);
          onQueuesChanged?.();
          if (!form.order) {
            resetFilters();
            pagination.onPageChange(1);
          }
          if (order.status === "ordered") onAdvance?.(order.number);
          toast({ title: form.order ? "Purchase order updated" : "Purchase order created", description: order.number });
        }} />;
  }

  const filterControls = <>
    {(!approvalQueue || embedded) && <>
      <select aria-label="Supplier" className="select w-auto max-w-full py-2 text-[11.5px]" value={supplier} onChange={(event) => setSupplier(event.target.value)}>
        <option value="all">All suppliers</option>
        {suppliers.map((name) => <option value={name} key={name}>{name}</option>)}
      </select>
      {!inWorkflow && <select aria-label="Approval status" className="select w-auto max-w-full py-2 text-[11.5px]" value={approval} onChange={(event) => setApproval(event.target.value)}>
        <option value="all">All approvals</option>
        <option value="pending">Awaiting approval</option>
        <option value="approved">Approved</option>
      </select>}
    </>}
    {!inWorkflow && (search || status !== "all" || supplier !== "all" || approval !== "all") && <button type="button" className="btn-ghost text-xs" onClick={resetFilters}>
      <X aria-hidden="true" className="size-3.5" /> Clear
    </button>}
  </>;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader eyebrow="Inventory / Orders" title={heading ?? (approvalQueue ? "Purchase Approvals" : "Purchase Orders")} titleAs={embedded ? "h2" : "h1"}
        description={approvalQueue ? embedded && !inWorkflow ? "Review pending and approved purchase orders." : "Review purchase orders awaiting approval." : "Manage supplier orders and track expected deliveries."}
        actions={<>
          <button type="button" className="btn-secondary" disabled={!filtered.length} onClick={exportOrders}>
            <Download className="size-3.5" /> Export
          </button>
          {!approvalQueue && isAdmin && (
            <button type="button" className="btn-primary" disabled={!canManage} onClick={() => setForm({})}>
              <Plus className="size-3.5" /> New Purchase Order
            </button>
          )}
        </>} />

      {!approvalQueue && !inWorkflow && <dl className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Total orders", value: records.length, hint: "All suppliers", icon: Package, color: "bg-mint text-forest" },
          { label: "Order value", value: currency(value, true), hint: "All purchase orders", icon: IndianRupee, color: "bg-sky/15 text-sky" },
          { label: "Awaiting approval", value: pendingApproval, hint: "Orders ready for review", icon: ClipboardCheck, color: "bg-clay/10 text-clay" },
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
        {renderToolbar ? renderToolbar(filterControls) : <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PurchaseOrderSearch value={search} onChange={setSearch} />
            <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">{filterControls}</div>
          </div>
          {!approvalQueue && !inWorkflow && <Tabs items={[
            { id: "all", label: "All", count: records.length },
            { id: "draft", label: labels.draft, count: drafts },
            { id: "ordered", label: labels.ordered, count: ordered },
          ]} value={status} onChange={(item) => setStatus(item as typeof status)} layoutId="purchase-order-status-tabs" />}
        </div>}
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
              <table className="data-table min-w-[900px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3">
                <thead><tr><th>Order</th><th>Supplier</th><th>Order items</th><th>Status</th>{!inWorkflow && <th>Approval</th>}<th>Carrier</th><th>Expected</th><th className="text-right">Total</th><th className="w-px text-right">Actions</th></tr></thead>
                <tbody>{pagination.items.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <button type="button" className="whitespace-nowrap font-bold text-ink hover:text-emerald" onClick={() => setSelected(order)}>{order.number}</button>
                      <p className="mt-0.5 text-[10px] text-muted">{formatDate(order.createdAt)}</p>
                      {order.sourceQuotation && <p className="text-[10px] text-muted">{sourceReference(order)}</p>}
                    </td>
                    <td>
                      <button type="button" className="group flex items-center gap-2 text-left" onClick={() => setSelected(order)}>
                        <Avatar initials={initialsOf(order.supplier)} name={order.supplier} size="sm" />
                        <span className="min-w-0">
                          <span className="block max-w-[170px] truncate text-xs font-semibold text-emerald group-hover:underline">{order.supplier}</span>
                          {order.details?.subject && <span className="block max-w-[170px] truncate text-[10px] text-muted">{order.details.subject}</span>}
                        </span>
                      </button>
                    </td>
                    <td>
                      <p className="max-w-52 truncate text-xs text-ink-soft" title={order.items.map((item) => item.name).join(", ")}>{order.items[0]?.name ?? "—"}{order.items.length > 1 && ` +${order.items.length - 1}`}</p>
                      {order.items[0]?.sku && <p className="mt-0.5 text-[10px] text-muted">{order.items[0].sku}</p>}
                    </td>
                    <td><PurchaseProgress order={order} /></td>{!inWorkflow && <td><ApprovalStatus order={order} /></td>}
                    <td className="text-[11px] text-ink-soft">{order.details?.carrier || "—"}</td>
                    <td className="text-[11px] text-muted">{expectedDate(order.expectedOn)}</td>
                    <td className="text-right font-bold tabular">{currency(order.total)}</td>
                    <td>{orderActions(order)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="divide-y divide-line md:hidden">
              {pagination.items.map((order) => (
                <article key={order.id} className="space-y-2 p-4 text-xs">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" className="font-bold text-forest hover:underline" onClick={() => setSelected(order)}>{order.number}</button>
                    <PurchaseProgress order={order} />
                  </span>
                  <span className="flex flex-wrap justify-between gap-2"><span>{order.supplier}</span><strong>{currency(order.total)}</strong></span>
                  {order.sourceQuotation && <p className="text-xs text-muted">{sourceReference(order)}</p>}
                  <span className="block text-muted">{order.items.length} {order.items.length === 1 ? "item" : "items"} · Expected {expectedDate(order.expectedOn)}</span>
                  <div className="flex flex-wrap items-center justify-between gap-2">{!inWorkflow && <ApprovalStatus order={order} />}{orderActions(order)}</div>
                </article>
              ))}
            </div>
            <Pagination label={approvalQueue ? "Purchase approval pages" : "Purchase order pages"} {...pagination}
              summary={`Showing ${pagination.start}\u2013${pagination.end} of ${pagination.total} ${approvalQueue ? "orders for approval" : "purchase orders"}`} />
          </>
        )}
      </section>

      {canManage && deleteTarget && <Modal open size="sm" title={deleteTarget.approvedAt ? "Remove purchasing approval?" : "Delete purchase order?"} description={deleteTarget.number}
        onClose={() => { if (!deletePending.current) setDeleteTarget(undefined); }}
        footer={<>
          <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
          <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeOrder()}>
            {deleting ? "Saving..." : deleteTarget.approvedAt ? "Remove approval" : "Delete order"}
          </button>
        </>}>
        <p className="text-sm text-muted">{deleteTarget.approvedAt
          ? "The order will return to Awaiting approval and can be edited again."
          : "This permanently removes the purchase order and its line items."}</p>
        {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
      </Modal>}

      {selected && <Modal open onClose={() => { setSelected(null); setApprovalError(""); }} title={selected.number} description={[selected.details?.subject, selected.supplier].filter(Boolean).join(" / ")} size="lg"
        footer={user?.role === "admin" && selected.status === "ordered" && !selected.approvedAt &&
          <button type="button" className="btn-primary" disabled={approving} onClick={() => void approve(selected)}>
            {approving ? "Approving…" : "Approve purchase order"}
          </button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <PurchaseProgress order={selected} />
            {selected.approvedAt && <Link className="btn-secondary" href={`/purchasing?section=goods-receipts&search=${encodeURIComponent(selected.number)}`}>Shipment / GRN</Link>}
            <span>Created {formatDate(selected.createdAt)}</span>
            <span>Expected {expectedDate(selected.expectedOn)}</span>
            {selected.approvedAt && <span>Approved {formatDate(selected.approvedAt)}</span>}
          </div>
          {selected.sourceQuotation && <p className="text-sm text-ink-soft">
            Source {sourceReference(selected)}{selected.quotedAmountCents != null && <> · Quoted {currency(selected.quotedAmountCents / 100)}</>}
          </p>}
          {!selected.items.length && <p className="text-sm text-muted">No order items have been entered.</p>}
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="data-table min-w-[420px]">
              <thead><tr><th>Product</th><th>Quantity</th><th>Unit cost</th><th className="text-right">Total</th></tr></thead>
              <tbody>{selected.items.map((item) => (
                <tr key={item.id}>
                  <td className="font-semibold">{item.name}<p className="text-[10px] font-normal text-muted">{item.sku}</p>{item.description && <p className="whitespace-pre-wrap text-xs font-normal text-muted">{item.description}</p>}</td>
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

function ApprovalStatus({ order }: { order: PurchaseOrder }) {
  if (order.approvedAt) return <span className="chip bg-mint text-forest ring-emerald/20">Approved</span>;
  return awaitingApproval(order)
    ? <span className="chip whitespace-nowrap bg-gold-soft text-ink ring-gold/30">Awaiting approval</span>
    : <span className="text-muted">—</span>;
}
