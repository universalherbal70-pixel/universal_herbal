"use client";

import Link from "next/link";
import { warehouseLink, inboundLink } from "@/lib/purchase-links";
import { useState, type FormEvent } from "react";
import type { PurchaseOrder } from "@herbal/types";
import { workspaceApi, shipmentPath, updateShipment } from "@/lib/api";

const steps = [
  ["Pending", "bg-amber-100 text-amber-900"],
  ["Confirmed", "bg-blue-100 text-blue-900"],
  ["Draft GRN", "bg-indigo-100 text-indigo-900"],
  ["Courier Assignment", "bg-purple-100 text-purple-900"],
  ["Supplier Dispatch", "bg-orange-100 text-orange-900"],
  ["In Transit", "bg-cyan-100 text-cyan-900"],
  ["Goods Received", "bg-emerald-100 text-emerald-900"],
];

function stage(order: PurchaseOrder) {
  const s = order.shipment;
  if (!order.approvedAt) return 0;
  if (order.items.every(i => i.receivedQuantity === i.quantity)) {
    return 6;
  }
  return s?.transitAt ? 5 : s?.dispatchedAt ? 4 : s?.arrangement ? 3 : s ? 2 : 1;
}

export function PurchaseProgress({ order }: { order: PurchaseOrder }) {
  if (order.status === "draft") return <span className="chip bg-slate-100 text-slate-800">Draft</span>;
  const index = stage(order);
  const [label, color] = steps[index];
  const partial = index === 5 && order.items.some(i => i.receivedQuantity);
  return <span className={`chip whitespace-nowrap ${color}`}>
    {label}{partial ? " / Partial" : ""}
  </span>;
}

export function shipmentAction(order: PurchaseOrder) {
  return ["View order", "View confirmation", "Assign courier", "Record dispatch", "Mark in transit",
    "Track / Go to GRN", "View receipt"][stage(order)];
}

const guidance = [
  "Approval is required before assigning a courier.",
  "The draft GRN reference will appear here after confirmation.",
  "The draft GRN is ready. Choose who will arrange transport and enter the courier name. Saving records the assignment on this PO.",
  "Share the assignment with the supplier. Once the goods leave, enter the LR and vehicle numbers and attach the dispatch document.",
  "Dispatch is recorded. Confirm that the courier has left with the goods to unlock GRN entry.",
  "While the shipment is on the way, you can update tracking. When the goods arrive, go to GRN to record the delivery.",
  "All goods have been received. Open the warehouse to see the updated quantities.",
];

export function ShipmentPanel({ order, admin, refresh, openGrn }: {
  order: PurchaseOrder; admin: boolean; refresh: () => Promise<void>; openGrn: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const s = order.shipment;
  const message = [
    `Hello ${order.supplier},`,
    `PO ${order.number} | ${s?.grn}`,
    s?.arrangement === "Supplier" ? `Please arrange dispatch with ${s.carrier}.` : `We are arranging pickup with ${s?.carrier}. Please confirm when the goods are ready.`,
    "Please share the LR number, vehicle number and shipment document after dispatch.",
  ].join("\n");
  const index = stage(order);
  const action = index === 2 ? "assign" : index === 3 ? "dispatch" : index === 4 ? "transit" : "track";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await updateShipment(order.id, action, data);
      await refresh();
      setNotice(({
        assign: "Courier assigned. No message has been sent.",
        dispatch: "Supplier dispatch saved.",
        transit: "Shipment marked in transit. GRN entry is now available.",
        track: "Tracking updated.",
      })[action]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the order.");
    } finally { setBusy(false); }
  }

  return <section className="card space-y-4 p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="section-title">{s?.grn ?? order.number}</h2><PurchaseProgress order={order} />
    </div>
    <ol className="flex flex-wrap gap-2">
      {steps.map(([label, color], i) => <li key={label} aria-current={index === i ? "step" : undefined}
        className={`rounded-lg px-3 py-2 text-xs font-semibold ${i <= index ? color : "bg-slate-50 text-slate-500"} ${i === index ? "ring-1 ring-current" : ""}`}>
        {i < index ? "✓" : i + 1} {label}</li>)}
    </ol>
    {s?.arrangement && <p>{s.arrangement}-arranged · {s.carrier}</p>}
    {s?.dispatchedAt && <p>LR {s.lr} · Vehicle {s.vehicle} · Dispatched {new Date(s.dispatchedAt).toLocaleString()} · <a className="underline" target="_blank" rel="noreferrer" href={`${workspaceApi()}/crm/${shipmentPath(order.id)}/document`}>Shipment document</a></p>}
    {s?.transitAt && <p className="break-words">In transit since {new Date(s.transitAt).toLocaleString()} {s.tracking && " · " + s.tracking}</p>}
    <div className="flex flex-wrap gap-3 text-xs font-semibold text-forest">
      <Link className="underline" href={"/suppliers?section=documents&search=" + encodeURIComponent(order.supplier)}>Supplier documents</Link>
      {s && <Link className="underline" href={inboundLink(order.number)}>Logistics</Link>}
      {order.items.some(item => item.receivedQuantity) && <Link className="btn-primary" href={warehouseLink(order.number)}>View warehouse stock</Link>}
    </div>
    {notice && <p role="status" className="font-semibold text-emerald-800">{notice}</p>}
    {admin && s && <div className="space-y-2 rounded-xl border border-line bg-paper p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{index < 5 ? "Next step" : index === 5 ? "Delivery" : "Completed"}</p>
      <h3 className="text-lg font-semibold">{index === 6 ? "Goods received" : index === 5 ? "Have the goods arrived?" : shipmentAction(order)}</h3>
      <p className="text-ink-soft">{guidance[index]}</p>
      {index === 5 && <button type="button" className="btn-primary" disabled={busy} onClick={openGrn}>Go to GRN</button>}
      {index >= 2 && index < 5 && <p className="text-xs font-semibold text-muted">Go to GRN becomes available after you mark the shipment in transit.</p>}
    </div>}
    {!admin && order.approvedAt && <p>Only administrators can update this shipment or record a GRN.</p>}
    {s?.arrangement && index === 3 && admin && <div className="space-y-3 rounded-xl border border-line p-4">
      <h3 className="font-semibold">Send courier assignment to supplier</h3>
      <p className="whitespace-pre-line break-words text-ink-soft">{message}</p>
      <div className="flex flex-wrap gap-2">
        <a className="btn-secondary" href={`mailto:?subject=${encodeURIComponent("Courier assignment for " + order.number)}&body=${encodeURIComponent(message)}`}>Open email draft</a>
        <button type="button" className="btn-secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(message); setNotice("Message copied. Paste it into your supplier chat or email."); }
          catch { setError("Select and copy the supplier message above."); }
        }}>Copy message</button>
      </div>
      <p className="text-xs text-muted">Add the supplier email address, review the draft and send it from your email app.</p>
    </div>}
    {admin && s && index < 6 && <form key={action} onSubmit={submit}>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        {action === "assign" && <>
          <div className="grid w-full gap-3 sm:grid-cols-2">
            {["Supplier", "Buyer"].map(party => <label key={party} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4 has-checked:border-emerald-600 has-checked:bg-emerald-50">
              <input type="radio" required name="arrangement" value={party} className="mt-1 accent-emerald-700" />
              <span><strong>{party}-arranged</strong><span className="mt-1 block text-xs text-ink-soft">{party === "Supplier" ? "The supplier books the courier." : "Your team books pickup from the supplier."}</span></span>
            </label>)}
          </div>
          <label className="grow font-semibold">Courier / transporter name<input className="input mt-1" required name="carrier" maxLength={160} defaultValue={order.details?.carrier} /></label>
        </>}
        {action === "dispatch" && <>
          <label>LR number<input className="input mt-1" name="lr" required maxLength={100} /></label>
          <label>Vehicle number<input className="input mt-1" name="vehicle" required maxLength={40} /></label>
          <label className="min-w-0">Shipment document (PDF or photo, 5 MB)<input className="input mt-1" name="document" type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp" /></label>
        </>}
        {action === "track" && <label className="grow">Latest location or delivery update<input className="input mt-1" name="tracking" required maxLength={500} defaultValue={s.tracking ?? ""} /></label>}
        <button className="btn-primary">{({ assign: "Save courier assignment", dispatch: "Record supplier dispatch", transit: "Mark in transit", track: "Update tracking" })[action]}</button>
      </fieldset>
    </form>}

    {error && <p className="text-clay" role="alert">{error}</p>}
  </section>;
}
