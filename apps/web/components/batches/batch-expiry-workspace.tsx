"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Boxes, CalendarClock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { batchExpiryNavigation, batchExpirySections } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import type { BatchEntry, BatchIdentity, BatchOverview, Product } from "@herbal/types";
import { NavGlyph } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { archiveBatch, createBatch, listBatchOverview, updateBatch } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";

export type BatchExpirySection = keyof typeof batchExpirySections;

const expiryLabels: Record<BatchEntry["expiryStatus"], string> = {
  "no-date": "No expiry date", expired: "Expired", "due-soon": "Due within 30 days", current: "Current",
};
const alertOptions = [
  ["attention", "Needs attention"],
  ["all", "All batches"],
  ["expired", "Expired"],
  ["due-soon", "Expiring within 30 days"],
  ["retest", "Retest due"],
  ["no-date", "No expiry date"],
] as const;
const date = (value?: string | null) => value ? formatDate(`${value}T00:00:00`) : "—";
const keyFor = ({ productId, batchNumber }: BatchIdentity) => JSON.stringify([productId, batchNumber]);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not complete the batch request.";
type Row = { id: string; cells: ReactNode[] };

export function BatchExpiryWorkspace({ section }: { section: BatchExpirySection }) {
  const { state, user, hydrated } = useCrm();
  const { toast } = useToast();
  const [data, setData] = useState<BatchOverview>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [alert, setAlert] = useState("attention");
  const [form, setForm] = useState<{ batch?: BatchEntry; readOnly?: boolean }>();
  const [deleteTarget, setDeleteTarget] = useState<BatchEntry>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);
  const isAdmin = user?.role === "admin";
  const products = state.products.filter(({ status }) => status !== "archived");

  useEffect(() => {
    const controller = new AbortController();
    listBatchOverview(controller.signal).then(
      (result) => { if (!controller.signal.aborted) { setData(result); setError(""); } },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const batches = data?.batches ?? [];
  const tracing = section === "tracking";
  const alerts = section === "expiry-alerts";
  const expired = batches.filter((batch) => batch.expiryStatus === "expired").length;
  const expiring = batches.filter((batch) => batch.expiryStatus === "due-soon").length;
  const retest = batches.filter(({ retestDue }) => retestDue).length;
  const term = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) => fields.some((field) => field?.toLowerCase().includes(term));
  const matchesAlert = (batch: BatchEntry) => !alerts || alert === "all"
    || (alert === "attention" && (batch.expiryStatus !== "current" || batch.retestDue))
    || (alert === "retest" && batch.retestDue) || batch.expiryStatus === alert;

  const headers = tracing ? ["Batch", "Product", "Source", "Reference", "Date", "Source status"]
    : ["Batch", "Product", "Warehouse", "Expiry date", "Retest date", "Status", "Actions"];
  const rows: Row[] = tracing ? (data?.activity ?? [])
    .filter((item) => matches(item.batchNumber, item.productName, item.sku, item.source, item.reference, item.status))
    .map((item) => ({ id: item.id, cells: [
      <span className="font-semibold">{item.batchNumber}</span>,
      <>{item.productName}<p className="text-xs text-muted">{item.sku}</p></>,
      item.source, item.reference || "—", date(item.occurredOn), item.status || "—",
    ] }))
    : batches.filter((batch) => matchesAlert(batch) && matches(batch.batchNumber, batch.productName, batch.sku, batch.warehouse, batch.notes))
      .map((batch) => ({ id: keyFor(batch), cells: [
        <><button type="button" className="text-left font-semibold text-forest hover:underline"
          onClick={() => setForm({ batch, readOnly: true })}>{batch.batchNumber}</button>
          <p className="text-xs text-muted">{batch.id ? "Registered" : "CRM activity"}</p></>,
        <>{batch.productName}<p className="text-xs text-muted">{batch.sku}</p></>,
        batch.warehouse || "—", date(batch.expiresOn), date(batch.retestOn),
        <div className="flex flex-wrap gap-1.5">
          <span className={`chip ${batch.expiryStatus === "expired" ? "bg-clay/10 text-clay"
            : batch.expiryStatus === "current" ? "bg-mint text-forest" : "bg-gold-soft text-ink"}`}>{expiryLabels[batch.expiryStatus]}</span>
          {batch.retestDue && <span className="chip bg-gold-soft text-ink">Retest due</span>}
        </div>,
        isAdmin ? <div className="flex gap-1">
          <button type="button" className="icon-btn size-8" title={batch.id ? "Edit batch dates" : "Register batch dates"}
            aria-label={`Edit batch ${batch.batchNumber}`} onClick={() => setForm({ batch })}>
            <Pencil aria-hidden="true" className="size-3.5" />
          </button>
          <button type="button" className="icon-btn size-8 text-clay" title="Remove batch from register"
            aria-label={`Remove batch ${batch.batchNumber}`} onClick={() => { setDeleteError(""); setDeleteTarget(batch); }}>
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div> : <button type="button" className="btn-secondary" onClick={() => setForm({ batch, readOnly: true })}>View</button>,
      ] }));
  const pagination = usePagination(rows, JSON.stringify([section, term, alert]));
  const title = batchExpirySections[section];

  async function remove() {
    if (!isAdmin || !deleteTarget || deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await archiveBatch({ productId: deleteTarget.productId, batchNumber: deleteTarget.batchNumber });
      setData((current) => current && { ...current, batches: current.batches.filter((batch) => keyFor(batch) !== keyFor(deleteTarget)) });
      retry((value) => value + 1);
      setDeleteTarget(undefined);
      toast({ title: "Batch removed from register", description: deleteTarget.batchNumber });
    } catch (cause) {
      setDeleteError(errorText(cause));
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  return <div className="min-w-0 space-y-5">
    <section className="chemical-catalogue-hero space-y-5 rounded-[26px] border border-line px-4 py-5 shadow-card sm:px-6">
      <PageHeader eyebrow="ERP" title="Batch & Expiry" actions={isAdmin && <button type="button" className="btn-primary"
        disabled={!data || !hydrated || !products.length} onClick={() => setForm({})}>
        <Plus aria-hidden="true" className="size-4" /> Add Batch
      </button>} />
      <nav aria-label="Batch and expiry sections" className="grid gap-2 sm:grid-cols-3">
        {batchExpiryNavigation.items.map(({ href, label, icon }) => {
          const id = href.slice("/batch-expiry/".length);
          const selected = id === section;
          return <Link key={id} href={id === "batch-list" ? "/batch-expiry" : `/batch-expiry?section=${id}`}
            scroll={false} aria-current={selected ? "page" : undefined}
            className={cn("flex min-h-14 items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition sm:px-3",
              selected ? "border-forest bg-forest text-white shadow-sm" : "border-line bg-surface/90 text-ink-soft hover:border-emerald/40 hover:bg-mint/60")}>
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", selected ? "bg-white/15" : "bg-mint text-forest")}>
              <NavGlyph name={icon} className="size-4" />
            </span>
            {label}
          </Link>;
        })}
      </nav>
    </section>
    <SummaryCards className="sm:grid-cols-3" stats={[
      { label: "Batches tracked", value: data ? String(batches.length) : "—", icon: <Boxes className="size-4" />, accent: "#155ca8" },
      { label: "Expired or due soon", value: data ? String(expired + expiring) : "—", icon: <AlertTriangle className="size-4" />, accent: "#a56428" },
      { label: "Retest due", value: data ? String(retest) : "—", icon: <CalendarClock className="size-4" />, accent: "#4e7a8a" },
    ]} />
    <PageHeader eyebrow="Batch & Expiry" title={title} titleAs="h2"
      description={tracing ? "Batch references from the catalogue, sample requests, and returns." : undefined} />
    <section className="card overflow-hidden" aria-label={title}>
      <div className="flex flex-wrap gap-3 border-b border-line bg-paper/40 p-4">
        <div className="relative w-full sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" type="search" aria-label={`Search ${title}`} placeholder={tracing ? "Search batches, products, or references" : "Search batches, products, or warehouses"}
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {alerts && <select aria-label="Expiry and retest status" className="select w-full sm:w-auto" value={alert}
          onChange={(event) => setAlert(event.target.value)}>
          {alertOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>}
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !data ? <p role="status" className="p-4 text-sm text-muted">Loading batch records...</p>
        : !rows.length ? <div className="p-4"><EmptyState title={term || alerts ? "No matching batches" : tracing ? "No batch activity yet" : "No batches yet"} /></div>
        : <>
          <div className="hidden overflow-x-auto lg:block"><table className="data-table min-w-[44rem]">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(({ id, cells }) => <tr key={id}>
              {cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
            </tr>)}</tbody>
          </table></div>
          <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
            {pagination.items.map(({ id, cells }) => <li key={id} className="min-w-0 rounded-xl border border-line p-3">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {cells.map((cell, index) => <div key={headers[index]}
                  className={cn("min-w-0 break-words", (index === 0 || headers[index] === "Actions") && "col-span-2")}>
                  <dt className={headers[index] === "Actions" ? "sr-only" : "text-xs text-muted"}>{headers[index]}</dt><dd>{cell}</dd>
                </div>)}
              </dl>
            </li>)}
          </ul>
          <Pagination label={`${title} pages`} {...pagination} summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total}`} />
        </>}
    </section>
    {form && (form.readOnly || isAdmin) && <BatchForm products={products} {...form} onClose={() => setForm(undefined)} onSaved={() => {
      setForm(undefined);
      if (!form.batch) { setSearch(""); setAlert("all"); pagination.onPageChange(1); }
      retry((value) => value + 1);
      toast({ title: "Batch saved" });
    }} />}
    {isAdmin && deleteTarget && <Modal open size="sm" title="Remove batch from register?" description={deleteTarget.batchNumber}
      onClose={() => { if (!deletionPending.current) setDeleteTarget(undefined); }}
      footer={<><button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
        <button type="button" className="btn-primary" disabled={deleting} onClick={() => void remove()}>{deleting ? "Removing..." : "Remove batch"}</button></>}>
      <p className="text-sm text-muted">This removes the batch from the register and expiry alerts. Its original CRM activity remains in Traceability.</p>
      {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
    </Modal>}
  </div>;
}

function BatchForm({ products, batch, readOnly = false, onClose, onSaved }: {
  products: Product[]; batch?: BatchEntry; readOnly?: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [productId, setProductId] = useState(batch?.productId ?? "");
  const [batchNumber, setBatchNumber] = useState(batch?.batchNumber ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || pending.current) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim() || null;
    const dates = { expiresOn: read("expiresOn"), retestOn: read("retestOn"), notes: read("notes") };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (batch?.id) await updateBatch(batch.id, dates);
      else await createBatch({ productId, batchNumber: batchNumber.trim(), ...dates });
      onSaved();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal open size="sm" title={readOnly ? "Batch details" : batch?.id ? "Edit Batch" : "Add Batch"}
    description={batch?.sources.length ? batch.sources.join(", ") : undefined}
    onClose={() => { if (!pending.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={busy || readOnly} className="grid gap-3">
        <label className="grid gap-1 text-sm font-semibold">Product
          {batch ? <span className="font-normal">{batch.productName} ({batch.sku})</span>
            : <select className="select min-w-0" required value={productId} onChange={(event) => {
              setProductId(event.target.value);
              setBatchNumber(products.find(({ id }) => id === event.target.value)?.lotNumber ?? "");
            }}>
              <option value="">Select product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
            </select>}
        </label>
        <label className="grid gap-1 text-sm font-semibold">Batch or lot number
          <input className="input" required maxLength={120} readOnly={Boolean(batch)} value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Expiry date
            <input className="input" type="date" name="expiresOn" max="9999-12-31" defaultValue={batch?.expiresOn ?? ""} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Retest date
            <input className="input" type="date" name="retestOn" max="9999-12-31" defaultValue={batch?.retestOn ?? ""} />
          </label>
        </div>
        <label className="grid gap-1 text-sm font-semibold">Notes
          <textarea className="input" name="notes" rows={3} maxLength={2000} defaultValue={batch?.notes ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{readOnly ? "Close" : "Cancel"}</button>
        {!readOnly && <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save Batch"}</button>}
      </div>
    </form>
  </Modal>;
}
