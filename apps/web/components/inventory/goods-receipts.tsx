"use client";
import { PurchaseProgress, ShipmentPanel, shipmentAction } from "./purchase-progress";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera, Pencil, Trash2, Upload } from "lucide-react";
import { formatDate } from "@herbal/shared";
import type { GoodsReceipt, PurchaseOrder } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { createGoodsReceipt, deleteGoodsReceipt, editGoodsReceipt, goodsReceiptPhotoUrl, listGoodsReceipts, listPurchaseOrders } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { isPurchaseOrderApproved } from "@/lib/purchasing-queues";

const totalOrdered = (order: PurchaseOrder) => order.items.reduce((total, line) => total + line.quantity, 0);
const totalReceived = (order: PurchaseOrder) => order.items.reduce((total, line) => total + (line.receivedQuantity ?? 0), 0);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "The receipt could not be saved.";

export function GoodsReceipts({ workflowSearch, toolbar, initialOrderId }: { workflowSearch?: string; toolbar?: ReactNode; initialOrderId?: string | null }) {
  const { user } = useCrm();
  const [orders, setOrders] = useState<PurchaseOrder[]>();
  const [selected, setSelected] = useState<PurchaseOrder>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const inWorkflow = workflowSearch !== undefined;
  const term = workflowSearch?.trim().toLowerCase() ?? "";
  const matching = (orders ?? []).filter((order) =>
    (!inWorkflow || isPurchaseOrderApproved(order)) &&
    [order.number, order.shipment?.grn, order.shipment?.lr, order.shipment?.vehicle, order.supplier, order.details?.subject, ...order.items.flatMap(({ name, sku }) => [name, sku])]
      .some((value) => value?.toLowerCase().includes(term)));
  const pagination = usePagination(matching, term);

  useEffect(() => {
    const controller = new AbortController();
    listPurchaseOrders(controller.signal).then(
      (items) => {
        if (controller.signal.aborted) return;
        setOrders(items.filter(item => item.status === "ordered" || item.approvedAt));
        if (initialOrderId) setSelected(items.find(item => item.id === initialOrderId && item.approvedAt));
      },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt, initialOrderId]);

  if (selected) return <ReceiptForm refresh={async () => {
    const orders = await listPurchaseOrders();
    setOrders(orders.filter(item => item.status === "ordered" || item.approvedAt));
    setSelected(orders.find(item => item.id === selected.id));
  }} workflow={inWorkflow} order={selected} canEdit={user?.role === "admin" && Boolean(selected.approvedAt)} onClose={() => setSelected(undefined)} />;

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP / Purchasing" title="Shipments & Goods Receipts" titleAs="h2"
      description="Assign couriers, track dispatches and receive goods into the warehouse."
      actions={!inWorkflow && user?.role === "admin" && <Link className="btn-secondary" href="/purchasing?section=approvals" scroll={false}>Purchase Approvals</Link>} />
    <section className="card overflow-hidden" aria-label="Goods receipts">
      {toolbar}
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !orders ? <p role="status" className="p-4 text-sm text-muted">Loading purchase orders...</p>
        : !matching.length ? <div className="p-4"><EmptyState title={term ? "No matching purchase orders" : "No purchase orders ready for receipt"}
          description={term ? undefined : "Approve a purchase order to record a delivery."}
          action={<Link href="/purchasing?section=purchase-orders" className="btn-secondary" scroll={false}>View Purchase Orders</Link>} /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[700px]">
              <thead><tr>{["Purchase order", "Supplier", "Items", "Carrier", "Expected date", "Ordered", "Received", "Status", "Action"]
                .map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((order) => {
                const received = totalReceived(order);
                const ordered = totalOrdered(order);
                return <tr key={order.id}>
                  <td><span className="whitespace-nowrap font-semibold">{order.number}</span>{order.shipment && <p className="text-xs text-muted">{order.shipment.grn}</p>}
                    {order.details?.subject && <p className="mt-1 text-xs text-muted">{order.details.subject}</p>}
                  </td>
                  <td>{order.supplier}</td>
                  <td><span title={order.items.map((item) => item.name).join(", ")}>{order.items[0]?.name ?? "—"}{order.items.length > 1 && ` +${order.items.length - 1}`}</span>
                    {order.items[0]?.sku && <p className="text-xs text-muted">{order.items[0].sku}</p>}
                  </td>
                  <td>{order.shipment?.carrier || order.details?.carrier || "—"}</td>
                  <td className="whitespace-nowrap">{order.expectedOn ? formatDate(`${order.expectedOn}T00:00:00`) : "-"}</td>
                  <td className="tabular">{ordered}</td><td className="tabular">{received}</td>
                  <td><PurchaseProgress order={order} /></td>
                  <td><button type="button" className="btn-secondary" onClick={() => setSelected(order)}>
                    {user?.role === "admin" ? shipmentAction(order) : "View details"} <ArrowRight className="size-3.5" />
                  </button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <Pagination label="Goods receipt pages" {...pagination}
            summary={`Showing ${pagination.start}\u2013${pagination.end} of ${pagination.total} purchase orders`} />
        </>}
    </section>
  </div>;
}

function ReceiptForm({ order, canEdit, refresh, workflow, onClose }: {
  order: PurchaseOrder;
  refresh: () => Promise<void>;
  canEdit: boolean;
  workflow: boolean;
  onClose: () => void;

}) {
  const [grnOpen, setGrnOpen] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const canReceive = grnOpen && canEdit && Boolean(order.shipment?.transitAt) && totalReceived(order) < totalOrdered(order);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<File>();
  const [receipts, setReceipts] = useState<GoodsReceipt[]>();
  const [historyError, setHistoryError] = useState("");
  const [historyAction, setHistoryAction] = useState<{ receipt: GoodsReceipt; remove: boolean }>();
  const { toast } = useToast();
  const saving = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    listGoodsReceipts(order.id, controller.signal).then(
      (items) => { if (!controller.signal.aborted) setReceipts(items); },
      (cause) => { if (!controller.signal.aborted) setHistoryError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [order.id, historyVersion]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canReceive || saving.current) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const transporter = read("transporter");
    const receiptNumber = read("receiptNumber");
    if (!transporter || !receiptNumber || !photo) {
      setError("Enter the transporter and receipt number, and attach a receipt photo.");
      return;
    }
    if (photo.size > 5 * 1024 * 1024) {
      setError("Choose a receipt photo up to 5 MB.");
      return;
    }
    const lines = order.items.map((line) => ({ itemId: line.id, quantity: Number(form.get(line.id)) }));
    setError("");
    saving.current = true;
    setBusy(true);
    try {
      await createGoodsReceipt(order.id, {
        transporter, receiptNumber, receivedOn: read("receivedOn"), vehicleNumber: read("vehicleNumber"),
        notes: read("notes"), lines,
      }, photo);
      setGrnOpen(false);
      setPhoto(undefined);
      setHistoryVersion(v => v + 1);
      const complete = order.items.every((item, i) => lines[i].quantity === item.quantity);
      toast({ title: complete ? "GRN saved. Warehouse quantities updated." : "Partial receipt added to warehouse stock." });
      try { await refresh(); }
      catch { onClose(); toast({ title: "GRN saved. Reload the order list to see the latest status." }); }
    }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  return <div className="space-y-5">
    <div className="flex items-start gap-3">
      <button type="button" className="icon-btn mt-0.5 shrink-0" aria-label={canReceive ? "Back to shipment" : "Back to shipment list"} onClick={canReceive ? () => { setGrnOpen(false); setPhoto(undefined); setError(""); } : onClose} disabled={busy}>
        <ArrowLeft aria-hidden="true" className="size-4" />
      </button>
      <PageHeader eyebrow="ERP / Purchasing" title={canReceive ? "Goods Receipt Note (GRN)" : totalReceived(order) === totalOrdered(order) ? "Goods Received" : "Manage Shipment"} titleAs="h2" description={`${order.number} · ${order.supplier}`} />
    </div>
    {!canReceive && <ShipmentPanel order={order} admin={canEdit} refresh={refresh} openGrn={() => setGrnOpen(true)} />}
    {!order.approvedAt && <p className="card p-4 text-sm text-ink-soft">This purchase order is awaiting approval. After approval, assign a courier and record dispatch before receiving goods.</p>}
    {canReceive && <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={busy} className="card space-y-4 p-5 sm:p-6">
        <h2 className="section-title">{order.shipment?.grn}</h2>
        <p className="text-sm text-ink-soft">Confirm the delivery details, enter the received date, attach a receipt photo and update the quantities below. New quantities go to the assigned warehouse on hold.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Transporter <input className="input" name="transporter" required maxLength={160} defaultValue={order.shipment?.carrier ?? order.details?.carrier} /></label>
          <label className="grid gap-1 text-sm font-semibold">Receipt or LR number <input className="input" name="receiptNumber" required maxLength={100} defaultValue={order.shipment?.lr ?? ""} /></label>
          <label className="grid gap-1 text-sm font-semibold">Received date <input className="input" type="date" name="receivedOn" required max="9999-12-31" /></label>
          <label className="grid gap-1 text-sm font-semibold">Vehicle number <input className="input" name="vehicleNumber" maxLength={40} defaultValue={order.shipment?.vehicle ?? ""} /></label>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">Receipt photo</p>
          <div className="flex flex-wrap gap-2">
            <label className="btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-emerald">
              <Camera aria-hidden="true" className="size-4" /> Take photo
              <input type="file" aria-label="Take receipt photo" className="sr-only" accept="image/jpeg,image/png,image/webp" capture="environment"
                onChange={(event) => { setPhoto(event.target.files?.[0] ?? photo); event.target.value = ""; }} />
            </label>
            <label className="btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-emerald">
              <Upload aria-hidden="true" className="size-4" /> Upload photo
              <input type="file" aria-label="Upload receipt photo" className="sr-only" accept="image/jpeg,image/png,image/webp"
                onChange={(event) => { setPhoto(event.target.files?.[0] ?? photo); event.target.value = ""; }} />
            </label>
          </div>
          <p className="break-all text-xs text-muted" aria-live="polite">{photo?.name ?? "JPG, PNG or WebP up to 5 MB."}</p>
        </div>
        <label className="grid gap-1 text-sm font-semibold">Delivery notes
          <textarea className="input" name="notes" rows={3} maxLength={2000} placeholder="Condition, shortages or other delivery details" />
        </label>
      </fieldset>
      <fieldset disabled={busy} className="card divide-y divide-line p-5 sm:p-6">
        <div className="pb-3">
          <h2 className="section-title">Received items</h2>
          <p className="mt-1 text-sm text-muted">Enter the total received to date, including earlier deliveries.</p>
        </div>
        {order.items.map((line) => <label key={line.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 py-3 text-sm">
          <span><span className="block font-semibold">{line.name}</span><span className="text-xs text-muted">{line.sku} | Ordered {line.quantity}</span></span>
          <input type="number" name={line.id} aria-label={`Received quantity for ${line.name}`}
            className="input" min={line.receivedQuantity ?? 0} max={line.quantity} step={1} required defaultValue={line.receivedQuantity ?? 0} />
        </label>)}
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save GRN"}</button>
      </div>
    </form>}
    {!canReceive && <section className="card space-y-2 p-5 text-sm">
      <h2 className="section-title">Order items</h2>
      {order.items.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2">
        <span>{item.name} ({item.sku})</span><span>{item.receivedQuantity ?? 0} of {item.quantity} received</span>
      </div>)}
    </section>}
    {(totalReceived(order) > 0 || Boolean(receipts?.length)) && <section className="card space-y-3 p-5 sm:p-6" aria-label="Receipt history">
      <h2 className="section-title">Receipt history</h2>
      {historyError ? <p role="alert" className="text-sm text-clay">{historyError}</p>
        : !receipts ? <p role="status" className="text-sm text-muted">Loading receipts...</p>
        : !receipts.length ? <p className="text-sm text-muted">No receipt photos have been saved for this order.</p>
        : receipts.map((receipt) => <details key={receipt.id} className="rounded-xl border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{receipt.receiptNumber} · {receipt.transporter} · {formatDate(`${receipt.receivedOn}T00:00:00`)}</summary>
          <div className="mt-3 space-y-2">
            <p>Recorded by {receipt.recordedBy} on {formatDate(receipt.createdAt)}</p>
            {receipt.vehicleNumber && <p>Vehicle {receipt.vehicleNumber}</p>}
            {receipt.notes && <p className="whitespace-pre-wrap break-words">{receipt.notes}</p>}
            <ul className="space-y-1 text-muted">{receipt.lines.map((line) => <li key={line.itemId}>{line.name} ({line.sku}) · {line.quantity} received to date</li>)}</ul>
            <div className="flex flex-wrap items-center gap-2">
              <a className="btn-secondary" href={goodsReceiptPhotoUrl(order.id, receipt.id)} target="_blank" rel="noreferrer">Open receipt photo</a>
              {workflow && canEdit && <Link className="btn-secondary" scroll={false}
                href={`/purchasing?${new URLSearchParams({ section: "purchase-returns", receipt: receipt.receiptNumber })}`}>Create supplier return</Link>}
              {canEdit && <>
                <button type="button" className="icon-btn size-8" title="Edit receipt details" aria-label={`Edit ${receipt.receiptNumber}`}
                  onClick={() => setHistoryAction({ receipt, remove: false })}><Pencil aria-hidden="true" className="size-3.5" /></button>
                <button type="button" className="icon-btn size-8 text-clay" title="Delete receipt document" aria-label={`Delete ${receipt.receiptNumber}`}
                  onClick={() => setHistoryAction({ receipt, remove: true })}><Trash2 aria-hidden="true" className="size-3.5" /></button>
              </>}
            </div>
          </div>
        </details>)}
    </section>}
    {canEdit && historyAction && <ReceiptHistoryAction orderId={order.id} {...historyAction} onClose={() => setHistoryAction(undefined)}
      onSaved={(id, updated) => {
        setReceipts((items) => updated ? items?.map((item) => item.id === id ? updated : item) : items?.filter((item) => item.id !== id));
        setHistoryAction(undefined);
        toast({ title: updated ? "Receipt details updated" : "Receipt document deleted" });
      }} />}
  </div>;
}

function ReceiptHistoryAction({ orderId, receipt, remove, onClose, onSaved }: {
  orderId: string; receipt: GoodsReceipt; remove: boolean; onClose: () => void; onSaved: (id: string, receipt?: GoodsReceipt) => void;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (remove) {
        await deleteGoodsReceipt(orderId, receipt.id);
        onSaved(receipt.id);
      } else {
        const updated = await editGoodsReceipt(orderId, receipt.id, {
          transporter: text("transporter"), receiptNumber: text("receiptNumber"), receivedOn: text("receivedOn"),
          vehicleNumber: text("vehicleNumber"), notes: text("notes"),
        });
        onSaved(receipt.id, updated);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal open size="sm" title={remove ? "Delete receipt document?" : "Edit receipt details"} description={receipt.receiptNumber}
    onClose={() => { if (!pending.current) onClose(); }}>
    <form onSubmit={submit} className="space-y-4">
      {remove ? <p className="text-sm text-muted">This permanently removes the receipt photo and delivery details. The order retains the received quantities.</p>
        : <fieldset disabled={busy} className="space-y-3">
          <label className="grid gap-1 text-sm">Transporter<input className="input" name="transporter" required maxLength={160} defaultValue={receipt.transporter} /></label>
          <label className="grid gap-1 text-sm">Receipt or LR number<input className="input" name="receiptNumber" required maxLength={100} defaultValue={receipt.receiptNumber} /></label>
          <label className="grid gap-1 text-sm">Received date<input className="input" type="date" name="receivedOn" required max="9999-12-31" defaultValue={receipt.receivedOn} /></label>
          <label className="grid gap-1 text-sm">Vehicle number<input className="input" name="vehicleNumber" maxLength={40} defaultValue={receipt.vehicleNumber ?? ""} /></label>
          <label className="grid gap-1 text-sm">Delivery notes<textarea className="input" name="notes" rows={3} maxLength={2000} defaultValue={receipt.notes ?? ""} /></label>
        </fieldset>}
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : remove ? "Delete receipt" : "Save details"}</button>
      </div>
    </form>
  </Modal>;
}
