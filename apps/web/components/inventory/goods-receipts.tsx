"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { formatDate } from "@herbal/shared";
import type { PurchaseOrder } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { listPurchaseOrders, recordFinanceReceipt } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const totalOrdered = (order: PurchaseOrder) => order.items.reduce((total, line) => total + line.quantity, 0);
const totalReceived = (order: PurchaseOrder) => order.items.reduce((total, line) => total + (line.receivedQuantity ?? 0), 0);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "The receipt could not be saved.";

export function GoodsReceipts() {
  const { user } = useCrm();
  const { toast } = useToast();
  const [orders, setOrders] = useState<PurchaseOrder[]>();
  const [selected, setSelected] = useState<PurchaseOrder>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const pagination = usePagination(orders ?? []);

  useEffect(() => {
    const controller = new AbortController();
    listPurchaseOrders(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setOrders(items.filter((item) => item.approvedAt)); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP / Purchasing" title="Goods Receipt Note"
      description="Record and review the quantities received against approved purchase orders." />
    <section className="card overflow-hidden" aria-label="Goods receipts">
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !orders ? <p role="status" className="p-4 text-sm text-muted">Loading approved purchase orders...</p>
        : !orders.length ? <div className="p-4"><EmptyState title="No approved purchase orders" /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[700px]">
              <thead><tr>{["Purchase order", "Supplier", "Expected date", "Ordered", "Received", "Status", "Action"]
                .map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((order) => {
                const received = totalReceived(order);
                const ordered = totalOrdered(order);
                return <tr key={order.id}>
                  <td className="whitespace-nowrap font-semibold">{order.number}</td><td>{order.supplier}</td>
                  <td className="whitespace-nowrap">{order.expectedOn ? formatDate(`${order.expectedOn}T00:00:00`) : "-"}</td>
                  <td className="tabular">{ordered}</td><td className="tabular">{received}</td>
                  <td><span className="chip bg-paper text-ink">{!received ? "Awaiting receipt" : received === ordered ? "Received" : "Partially received"}</span></td>
                  <td><button type="button" className="btn-secondary" onClick={() => setSelected(order)}>View <ArrowRight className="size-3.5" /></button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <Pagination label="Goods receipt pages" {...pagination} />
        </>}
    </section>
    {selected && <ReceiptForm order={selected} canEdit={user?.role === "admin"} onClose={() => setSelected(undefined)} onSaved={() => {
      setSelected(undefined);
      retry((value) => value + 1);
      toast({ title: "Received quantities saved" });
    }} />}
  </div>;
}

function ReceiptForm({ order, canEdit, onClose, onSaved }: {
  order: PurchaseOrder;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || saving.current) return;
    const form = new FormData(event.currentTarget);
    const lines = order.items.map((line) => ({ itemId: line.id, quantity: Number(form.get(line.id)) }));
    setError("");
    saving.current = true;
    setBusy(true);
    try { await recordFinanceReceipt(order.id, lines); onSaved(); }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  return <Modal open size="lg" title={order.number} description={order.supplier} onClose={() => { if (!saving.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      {canEdit && <p className="text-sm text-muted">Enter the total quantity received to date for each product.</p>}
      <fieldset disabled={busy || !canEdit} className="divide-y divide-line">
        {order.items.map((line) => <label key={line.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 py-3 text-sm">
          <span><span className="block font-semibold">{line.name}</span><span className="text-xs text-muted">{line.sku} | Ordered {line.quantity}</span></span>
          <input type="number" name={line.id} aria-label={`Received quantity for ${line.name}`}
            className="input" min={0} max={line.quantity} step={1} required defaultValue={line.receivedQuantity ?? 0} />
        </label>)}
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{canEdit ? "Cancel" : "Close"}</button>
        {canEdit && <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save received quantities"}</button>}
      </div>
    </form>
  </Modal>;
}
