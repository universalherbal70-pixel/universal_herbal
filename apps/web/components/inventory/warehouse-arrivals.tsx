"use client";

import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { WarehouseArrival } from "@herbal/types";
import { assignArrivalBatch, listWarehouseArrivals } from "@/lib/api";
import { warehouseLocation } from "@/lib/warehouses";
import { useCrm } from "@/lib/crm-store";
import { batchLink, qualityLink, warehouseLink } from "@/lib/purchase-links";
import { Modal } from "@/components/ui/modal";
import { Pagination, usePagination } from "@/components/ui/pagination";

const qcNumber = (value: number) => "QC-" + String(value).padStart(4, "0");

export function WarehouseArrivals({ batches = false, onAssigned }: { batches?: boolean; onAssigned?: () => void }) {
  const params = useSearchParams();
  const focus = batches ? params.get("arrival") : null;
  const { user } = useCrm();
  const [search, setSearch] = useState(batches ? "" : params.get("search") ?? "");
  const [rows, setRows] = useState<WarehouseArrival[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [editing, edit] = useState<WarehouseArrival>();
  const [saved, setSaved] = useState("");
  const [held, setHeld] = useState(!batches && params.get("held") === "1");
  const location = batches ? "" : params.get("location");

  useEffect(() => {
    const controller = new AbortController();
    listWarehouseArrivals(controller.signal).then(items => {
      if (!controller.signal.aborted) { setRows(items); setError(""); }
    }, () => { if (!controller.signal.aborted) setError("Could not load warehouse receipts."); });
    return () => controller.abort();
  }, [attempt]);

  const term = search.trim().toLowerCase();
  const matching = (rows ?? []).filter(r =>
    (!location || warehouseLocation(r.warehouse) === location) && (!batches || !r.batch || r.id === focus) && (!held || !r.releasedAt) &&
    [r.sku, r.productName, r.order, r.supplier, r.grn, r.warehouse, r.batch].some(v => v?.toLowerCase().includes(term)));
  if (focus) matching.sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  const page = usePagination(matching, JSON.stringify([term, held, focus]));
  if (batches && rows && !matching.length && !term && !saved && !error) return null;

  return <section className="card overflow-hidden" aria-label="Received warehouse stock">
    <div className="flex flex-wrap items-end justify-between gap-3 p-4">
      <div>
        <h2 className="section-title">{batches ? "Batch assignment" : location || "Received stock"}</h2>
        <p className="mt-1 text-sm text-muted">{batches ? "Enter the supplier batch number and expiry or retest date to create an inspection." : "Each row shows a received quantity. Held goods become available only after QC passes."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search receipts" className="input max-w-64" value={search} placeholder="Product, SKU, PO, GRN or supplier" onChange={e => setSearch(e.target.value)} />
        {location && <Link className="btn-secondary" href="/inventory/warehouses?section=received">All locations</Link>}
        {search && <button className="btn-secondary" onClick={() => setSearch("")}>Clear</button>}
        {!batches && <label className="text-sm"><input type="checkbox" checked={held} onChange={e => setHeld(e.target.checked)} /> On hold only</label>}
        <button className="btn-secondary" onClick={() => retry(n => n + 1)}>Refresh</button>
      </div>
    </div>
    {saved && <div role="status" className="flex items-center gap-3 bg-mint p-4 text-sm text-forest">
      Batch saved. {saved} is ready for inspection.
      <Link className="btn-primary" href={qualityLink(saved)}>Open QC</Link>
    </div>}
    {error ? <p role="alert" className="p-4 text-clay">{error}</p> : !rows ? <p className="p-4">Loading receipts...</p>
      : !matching.length ? <p className="p-4 text-sm text-muted">{saved ? "All received quantities have a batch." : "No matching receipts."}</p>
      : <div className="overflow-x-auto">
        <table className="data-table min-w-[760px]">
          <thead><tr>{["Product", "Warehouse", "Received qty", "Supplier / GRN", "Batch", "Status", "Next step"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{page.items.map(r => <tr key={r.id} className={r.id === focus ? "bg-mint/50" : ""}>
            <td><strong>{r.productName}</strong><p className="text-xs text-muted">{r.sku}</p></td>
            <td>{r.warehouse}</td>
            <td><strong>{r.quantity}</strong><p className="text-xs text-muted">{r.receivedOn}</p></td>
            <td>{r.supplier}<Link className="block text-xs text-forest hover:underline" href={batches ? warehouseLink(r.order) : "/purchasing?section=goods-receipts&search=" + encodeURIComponent(r.grn)}>{r.grn}</Link></td>
            <td>{r.batch ? <Link className="text-forest underline" href={batchLink(r.batch, r.productId)}>{r.batch}</Link> : "-"}</td>
            <td><span className={`chip whitespace-nowrap ${r.releasedAt ? "bg-emerald-100 text-emerald-900" : r.status === "Failed" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>
              {r.releasedAt ? "Released" : !r.batch ? "Awaiting batch" : r.status === "Failed" ? "QC failed / Held" : "QC pending"}
            </span></td>
            <td>{!r.batch ? batches ? hasAdminAccess(user?.role) ? <button className="btn-primary whitespace-nowrap" onClick={() => edit(r)}>Assign batch</button> : "Admin required"
              : <Link className="btn-secondary whitespace-nowrap" href={"/batch-expiry?arrival=" + encodeURIComponent(r.id)}>Batches &amp; Expiry</Link>
              : <Link className="btn-secondary whitespace-nowrap" href={qualityLink(r.inspectionNumber ? qcNumber(r.inspectionNumber) : r.grn)}>{r.releasedAt ? "View QC" : "Open QC"}</Link>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {matching.length > 0 && <Pagination label="Warehouse receipt pages" {...page} />}
    {editing && <AssignBatch row={editing} close={() => edit(undefined)} done={number => {
      edit(undefined); setSaved(qcNumber(number)); retry(n => n + 1); onAssigned?.();
    }} />}
  </section>;
}

function AssignBatch({ row, close, done }: { row: WarehouseArrival; close: () => void; done: (number: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) || "").trim();
    setBusy(true);
    try {
      const result = await assignArrivalBatch(row.id, {
        quantity: Number(read("quantity")), batchNumber: read("batch"), expiresOn: read("expiry") || null, retestOn: read("retest") || null,
      });
      done(result.inspectionNumber);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not assign this batch."); }
    finally { setBusy(false); }
  }
  return <Modal open size="sm" title="Assign batch" description={row.productName + " / " + row.grn} onClose={() => { if (!busy) close(); }}>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-3 text-sm">
        <p>{row.quantity} units at {row.warehouse}. For multiple batches, enter this batch&apos;s quantity only. The remainder stays here.</p>
        <label>Batch number<input className="input mt-1" name="batch" required maxLength={120} /></label>
        <label>Batch quantity<input className="input mt-1" type="number" name="quantity" required defaultValue={row.quantity} min={1} max={row.quantity} /></label>
        <label>Expiry date<input type="date" className="input mt-1" name="expiry" /></label>
        <label>Retest date<input type="date" className="input mt-1" name="retest" /></label>
        <p className="text-muted">Use the supplier expiry or retest date. Registered batch dates are reused.</p>
        {error && <p role="alert" className="text-clay">{error}</p>}
        <button className="btn-primary">{busy ? "Saving..." : "Save batch and send to QC"}</button>
      </fieldset>
    </form>
  </Modal>;
}
