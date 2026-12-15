"use client";

import Link from "next/link";
import { WarehouseArrivals } from "@/components/inventory/warehouse-arrivals";
import { batchLink, qualityLink } from "@/lib/purchase-links";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Boxes, CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { batchExpiryNavigation, batchExpirySections } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import type { BatchEntry, BatchIdentity, BatchOverview, Product } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { archiveBatch, createBatch, listBatchOverview, updateBatch } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export type BatchExpirySection = keyof typeof batchExpirySections;

const sectionTabs = batchExpiryNavigation.items.map(({ href, label }) => ({
  id: href.slice("/batch-expiry/".length) as BatchExpirySection, label,
}));
const needsAttention = (batch: BatchEntry) => batch.expiryStatus !== "current" || batch.retestDue;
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

export function BatchExpiryWorkspace({ section, initialSearch = "", productFilter = "" }: { section: BatchExpirySection; initialSearch?: string; productFilter?: string }) {
  const { state, user, hydrated } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const [data, setData] = useState<BatchOverview>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const [alert, setAlert] = useState("attention");
  const [scope, setScope] = useState("");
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

  const focused = Boolean(productFilter && initialSearch && search === initialSearch);
  const selectedLot = (lot: BatchIdentity) => !focused || (lot.productId === productFilter && lot.batchNumber === initialSearch);
  const batches = (data?.batches ?? []).filter(selectedLot);
  const activity = (data?.activity ?? []).filter(selectedLot);
  const results = new Map<string, Set<string>>();
  const pendingChecks = new Map<string, number>();
  for (const event of activity) {
    if (event.source !== "QC inspection" || !event.status) continue;
    const key = keyFor(event);
    if (event.inspectionNumber && event.status === "Pending") pendingChecks.set(key, event.inspectionNumber);
    const statuses = results.get(key) ?? new Set<string>();
    statuses.add(event.status);
    results.set(key, statuses);
  }
  const tracing = section === "tracking";
  const alerts = section === "expiry-alerts";
  const expired = batches.filter((batch) => batch.expiryStatus === "expired").length;
  const expiring = batches.filter((batch) => batch.expiryStatus === "due-soon").length;
  const retest = batches.filter(({ retestDue }) => retestDue).length;
  const scopeOptions = [...new Set(tracing ? activity.map((item) => item.source) : batches.map((batch) => batch.warehouse))]
    .filter((value): value is string => Boolean(value)).sort((a, b) => a.localeCompare(b));
  const counts: Record<BatchExpirySection, number> = {
    "batch-list": batches.length,
    tracking: activity.length,
    "expiry-alerts": batches.filter(needsAttention).length,
  };
  const term = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) => fields.some((field) => field?.toLowerCase().includes(term));
  const matchesAlert = (batch: BatchEntry) => !alerts || alert === "all"
    || (alert === "attention" && needsAttention(batch))
    || (alert === "retest" && batch.retestDue) || batch.expiryStatus === alert;

  const headers = tracing ? ["Batch", "Product", "Source", "Reference", "Date", "Source status"]
    : ["Batch", "Product", "Warehouse", "Expiry date", "Retest date", "Status", "Actions"];
  const rows: Row[] = tracing ? activity
    .filter((item) => (!scope || item.source === scope) && matches(item.batchNumber, item.productName, item.sku, item.source, item.reference, item.status, item.supplier, item.purchaseOrder))
    .map((item) => ({ id: item.id, cells: [
      <span key="batch" className="font-semibold">{item.batchNumber}</span>,
      <>{item.productName}<p className="text-xs text-muted">{item.sku}</p></>,
      item.source, item.source === "QC inspection" ? <div key="inspection">
        <Link className="font-semibold text-forest hover:underline" href={qualityLink(item.purchaseOrder && item.reference ? item.reference : item.batchNumber)}>{item.reference || "Inspection"}</Link>
        {item.purchaseOrder && <Link className="block text-xs text-forest hover:underline" href={"/purchasing?section=goods-receipts&search=" + encodeURIComponent(item.purchaseOrder)}>{item.purchaseOrder}</Link>}
        <p className="text-xs text-muted">{item.supplier}</p>
      </div> : item.reference || "-", date(item.occurredOn), item.status || "-",
    ] }))
    : batches.filter((batch) => (!scope || batch.warehouse === scope) && matchesAlert(batch) && matches(batch.batchNumber, batch.productName, batch.sku, batch.warehouse, batch.notes))
      .map((batch) => ({ id: keyFor(batch), cells: [
        <><button type="button" className="text-left font-semibold text-forest hover:underline"
          onClick={() => setForm({ batch, readOnly: true })}>{batch.batchNumber}</button>
          <Link className="block text-xs font-semibold text-forest hover:underline" href={batchLink(batch.batchNumber, batch.productId, true)}>Trace batch</Link>
          {pendingChecks.has(keyFor(batch)) && <Link className="btn-secondary" href={qualityLink("QC-" + String(pendingChecks.get(keyFor(batch))).padStart(4, "0"))}>Open QC</Link>}
          {Array.from(results.get(keyFor(batch)) ?? []).map(result => <span key={result} className={result === "Failed" ? "chip bg-red-100 text-red-900" : result === "Passed" ? "chip bg-green-100 text-green-900" : "chip bg-amber-100 text-amber-900"}>QC {result}</span>)}</>,
        <>{batch.productName}<p className="text-xs text-muted">{batch.sku}</p></>,
        batch.warehouse || "—", date(batch.expiresOn), date(batch.retestOn),
        <div key="status" className="flex flex-wrap gap-1.5">
          <span className={`chip ${batch.expiryStatus === "expired" ? "bg-clay/10 text-clay"
            : batch.expiryStatus === "current" ? "bg-mint text-forest" : "bg-gold-soft text-ink"}`}>{expiryLabels[batch.expiryStatus]}</span>
          {batch.retestDue && <span className="chip bg-gold-soft text-ink">Retest due</span>}
        </div>,
        isAdmin ? <div className="flex gap-1">
          <button type="button" className={batch.expiresOn ? "icon-btn size-8" : "btn-secondary"} title={batch.id ? "Edit batch dates" : "Register batch dates"}
            aria-label={`Edit batch ${batch.batchNumber}`} onClick={() => setForm({ batch })}>
            {batch.expiresOn ? <Pencil aria-hidden="true" className="size-3.5" /> : "Set dates"}
          </button>
          <button type="button" className="icon-btn size-8 text-clay" title="Remove batch from register"
            aria-label={`Remove batch ${batch.batchNumber}`} onClick={() => { setDeleteError(""); setDeleteTarget(batch); }}>
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div> : <button type="button" className="btn-secondary" onClick={() => setForm({ batch, readOnly: true })}>View</button>,
      ] }));
  const pagination = usePagination(rows, JSON.stringify([section, term, alert, scope]));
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
    <PageHeader eyebrow="ERP" title="Batch & Expiry"
      description={tracing ? "Trace a batch to its supplier, PO, GRN, inspections, samples and returns." : alerts ? "Review expired lots, expiry within 30 days, missing dates and overdue retests." : "Assign received warehouse goods to batches, enter expiry or retest dates, then send them to Quality Control."}
      actions={isAdmin && <button type="button" className="btn-primary"
        disabled={!data || !hydrated || !products.length} onClick={() => setForm({})}>
        <Plus aria-hidden="true" className="size-4" /> Add Batch
      </button>} />
    {!tracing && !alerts && !focused && <WarehouseArrivals batches onAssigned={() => retry(n => n + 1)} />}
    <section className="card overflow-hidden" aria-label={title}>
      <div className="border-b border-line/70 p-4">
        <SummaryCards className="sm:grid-cols-3" stats={[
          { label: "Batches tracked", value: data ? String(batches.length) : "—", icon: <Boxes className="size-4" />, accent: "#155ca8" },
          { label: "Expired or due soon", value: data ? String(expired + expiring) : "—", icon: <AlertTriangle className="size-4" />, accent: "#a56428" },
          { label: "Retest due", value: data ? String(retest) : "—", icon: <CalendarClock className="size-4" />, accent: "#4e7a8a" },
        ]} />
      </div>
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label={`Search ${title}`}
          placeholder={tracing ? "Search batches, products, or references" : "Search batches, products, or warehouses"}>
          <select aria-label={tracing ? "Activity source" : "Warehouse"} className="select w-auto max-w-full py-2 text-[11.5px]"
            value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="">{tracing ? "All sources" : "All warehouses"}</option>
            {scopeOptions.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          {alerts && <select aria-label="Expiry and retest status" className="select w-auto max-w-full py-2 text-[11.5px]"
            value={alert} onChange={(event) => setAlert(event.target.value)}>
            {alertOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>}
          {(search || scope || (alerts && alert !== "attention")) && <button type="button" className="btn-ghost text-xs" onClick={() => {
            setSearch(""); setScope(""); setAlert("attention");
          }}>Clear filters</button>}
        </SearchFilters>
        <nav aria-label="Batch and expiry sections">
          {focused && <Link className="btn-secondary mb-2" href={"/batch-expiry?section=" + section}>Show all batches</Link>}
          <Tabs items={sectionTabs.map((item) => ({ ...item, count: data ? counts[item.id] : undefined }))}
            value={section} layoutId="batch-expiry-tabs" onChange={(id) => {
              const params = new URLSearchParams({ section: id });
              if (focused) { params.set("productId", productFilter); params.set("search", search); }
              router.push("/batch-expiry?" + params, { scroll: false });
            }} />
        </nav>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !data ? <p role="status" className="p-4 text-sm text-muted">Loading batch records...</p>
        : !rows.length ? <div className="p-4"><EmptyState title={term || scope || alerts ? "No matching batches" : tracing ? "No batch activity yet" : "No batches yet"} /></div>
        : <div role="region" aria-label={`${title} table`} tabIndex={0} className="overflow-x-auto focus-visible:outline-emerald">
          <table className="data-table min-w-[44rem]">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(({ id, cells }) => <tr key={id}>
              {cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
      {data && !error && <Pagination label={`${title} pages`} {...pagination}
        summary={pagination.total > 0
          ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching {tracing ? "entries" : "batches"}</>
          : tracing ? "0 matching entries" : "0 matching batches"} />}
    </section>
    {form && (form.readOnly || isAdmin) && <BatchForm products={products} {...form} onClose={() => setForm(undefined)} onSaved={() => {
      setForm(undefined);
      if (!form.batch) { setSearch(""); setScope(""); setAlert("all"); pagination.onPageChange(1); }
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
