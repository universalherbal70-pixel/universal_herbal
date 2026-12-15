"use client";

import Link from "next/link";
import { batchLink } from "@/lib/purchase-links";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, ClipboardCheck, FlaskConical, Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { qualityControlNavigation, qualityControlSections } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import { qualityRecordStatuses, type Product, type QualityRecord, type QualityRecordInput, type QualityRecordKind } from "@herbal/types";
import { AddProductModal } from "@/components/products/add-product-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { deleteQualityRecord, listQualityRecords, saveQualityRecord } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export type QualitySection = keyof typeof qualityControlSections;

const recordKinds: Record<Exclude<QualitySection, "specifications">, QualityRecordKind> = {
  "incoming-inspection": "inspection",
  "lab-records": "lab-test",
  issues: "issue",
};

const addLabels: Record<QualityRecordKind, string> = {
  inspection: "Add Inspection",
  "lab-test": "Add Lab Test",
  issue: "Log Quality Issue",
};

const number = (record: QualityRecord) => `QC-${String(record.number).padStart(4, "0")}`;
const date = (value: string) => formatDate(`${value}T00:00:00`);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not complete the quality record request.";
const sortRecords = (a: QualityRecord, b: QualityRecord) => b.checkedOn.localeCompare(a.checkedOn) || b.number - a.number;
type Row = { id: string; cells: ReactNode[] };

export function QualityWorkspace({ section, initialSearch = "" }: { section: QualitySection; initialSearch?: string }) {
  const router = useRouter();
  const { state, user, hydrated, error: productError, updateProduct, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [records, setRecords] = useState<QualityRecord[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState("all");
  const [form, setForm] = useState<{ record?: QualityRecord; readOnly?: boolean }>();
  const [editingProduct, setEditingProduct] = useState<Product>();
  const [deleteTarget, setDeleteTarget] = useState<QualityRecord>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);
  const isAdmin = user?.role === "admin";
  const kind = section === "specifications" ? undefined : recordKinds[section];
  const products = state.products.filter(({ status }) => status !== "archived");
  const term = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) => fields.some((field) => field?.toLowerCase().includes(term));

  useEffect(() => {
    const controller = new AbortController();
    listQualityRecords(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setRecords(items); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const activeRecords = (records ?? []).filter((record) => record.kind === kind);
  const headers = kind ? ["Record", "Product", "Batch", "Reference", "Date", "Status", "Actions"]
    : ["Product", "SKU", "Chemical name", "CAS number", "Grade", "Batch", "Safety data sheet", ...(isAdmin ? ["Actions"] : [])];
  const rows: Row[] = kind
    ? activeRecords.filter((record) => (status === "all" || record.status === status)
      && matches(number(record), record.subject, record.productName, record.sku, record.batch, record.reference, record.notes, record.correctiveAction, record.purchaseItem?.order.number, record.purchaseItem?.order.supplier))
      .map((record) => ({
        id: record.id,
        cells: [
          <><button type="button" className="text-left font-semibold text-forest hover:underline"
            onClick={() => setForm({ record, readOnly: true })}>{record.subject}</button>
            <p className="text-xs text-muted">{number(record)}</p>
            {record.arrival && <p className="text-xs text-muted">{record.arrival.warehouse} / Qty {record.arrival.quantity} / {record.arrival.releasedAt ? "Released" : "On hold"}</p>}</>,
          <>{record.productName}<p className="text-xs text-muted">{record.sku}</p></>,
          record.batch && record.kind === "inspection" ? <Link key="lot" className="font-semibold text-forest hover:underline" href={batchLink(record.batch, record.productId)}>
            {record.batch}<span className="block text-xs">Batch dates</span></Link> : record.batch || "-",
          record.purchaseItem && record.reference ? <div key="grn">
            <Link className="font-semibold text-forest hover:underline" href={"/purchasing?" + new URLSearchParams({ section: "goods-receipts", order: record.purchaseItem.order.id, search: record.reference })}>{record.reference}</Link>
            <p className="text-xs text-muted">{record.purchaseItem.order.number} / {record.purchaseItem.order.supplier}</p>
          </div> : record.reference || "-", date(record.checkedOn),
          <span key="status" className={`chip ${record.status === "Failed" ? "bg-clay/10 text-clay"
            : ["Passed", "Resolved"].includes(record.status) ? "bg-mint text-forest" : "bg-gold-soft text-ink"}`}>
            <span className="size-1.5 rounded-full bg-current opacity-70" />{record.status}
          </span>,
          isAdmin && !record.arrival?.releasedAt ? <div className="flex gap-1">
            <button type="button" className={record.purchaseItemId && record.status === "Pending" ? "btn-secondary" : "icon-btn size-8"} title="Edit record" aria-label={`${record.purchaseItemId && record.status === "Pending" ? "Inspect" : "Edit"} ${number(record)}`} onClick={() => setForm({ record })}>
              {record.purchaseItemId && record.status === "Pending" ? "Inspect" : <Pencil aria-hidden="true" className="size-3.5" />}
            </button>
            <button type="button" className="icon-btn size-8 text-clay" disabled={Boolean(record.purchaseItemId)} title={record.purchaseItemId ? "Linked to a purchase receipt" : "Delete record"} aria-label={`Delete ${number(record)}`}
              onClick={() => { setDeleteError(""); setDeleteTarget(record); }}><Trash2 aria-hidden="true" className="size-3.5" /></button>
          </div> : <button type="button" className="btn-secondary" onClick={() => setForm({ record, readOnly: true })}>View</button>,
        ],
      }))
    : products.filter((product) => matches(product.name, product.sku, product.chemicalName, product.casNumber, product.grade, product.lotNumber))
      .map((product) => ({ id: product.id, cells: [
        <span key="product" className="font-semibold text-ink">{product.name}</span>, product.sku, product.chemicalName || "—",
        product.casNumber || "—", product.grade || "—", product.lotNumber || "—",
        product.sdsUrl && /^https?:[/][/]/i.test(product.sdsUrl)
          ? <a className="inline-flex items-center gap-1 font-semibold text-forest hover:underline" href={product.sdsUrl} target="_blank" rel="noreferrer">
            Open SDS <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a> : "—",
        ...(isAdmin ? [<div key="actions" className="flex gap-1">
          <button type="button" className="icon-btn size-8" title="Edit product specifications" aria-label={`Edit specifications for ${product.name}`}
            onClick={() => setEditingProduct(product)}><Pencil aria-hidden="true" className="size-3.5" /></button>
          <RecordRowActions title={product.name}
            deleteLabel="Delete specifications" deleteDescription="Clear the CAS number, grade, lot or batch, and safety data sheet."
            deleteDisabledReason={product.casNumber || product.grade || product.lotNumber || product.sdsUrl ? undefined : "No optional specifications to clear"}
            onDelete={() => updateProduct(product.id, { casNumber: null, grade: null, lotNumber: null, sdsUrl: null })} />
        </div>] : []),
      ] }));
  const pagination = usePagination(rows, JSON.stringify([section, term, status]));
  const loadError = kind ? error : productError && !products.length ? productError : "";
  const loading = kind ? !records : !hydrated;
  const title = qualityControlSections[section];
  const tabs = qualityControlNavigation.items.map(({ href, label }) => {
    const id = href.slice("/quality-control/".length) as QualitySection;
    const count = id === "specifications"
      ? hydrated ? products.length : undefined
      : records?.filter((item) => item.kind === recordKinds[id]).length;
    return { id, label, count };
  });

  async function remove() {
    if (!isAdmin || !deleteTarget || deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteQualityRecord(deleteTarget.id);
      setRecords((items) => items?.filter(({ id }) => id !== deleteTarget.id));
      setDeleteTarget(undefined);
      toast({ title: `${number(deleteTarget)} deleted` });
    } catch (cause) {
      setDeleteError(errorText(cause));
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  return <div className="min-w-0 space-y-5">
    <PageHeader eyebrow="ERP" title="Quality Control" description={kind === "inspection" ? "Inspect batches assigned from received warehouse stock. Passing releases that quantity to available stock. Failed batches remain on hold." : "Manage lab tests, quality issues and product specifications."}
      actions={isAdmin && kind && <button type="button" className="btn-primary"
        disabled={!records || !products.length} onClick={() => setForm({})}>
        <Plus aria-hidden="true" className="size-4" /> {addLabels[kind]}
      </button>} />
    <SummaryCards className="sm:grid-cols-3" stats={[
      { label: "Pending inspections", value: records ? String(records.filter((item) => item.kind === "inspection" && item.status === "Pending").length) : "—",
        icon: <ClipboardCheck className="size-4" />, accent: "#155ca8" },
      { label: "Pending lab tests", value: records ? String(records.filter((item) => item.kind === "lab-test" && item.status === "Pending").length) : "—",
        icon: <FlaskConical className="size-4" />, accent: "#4e7a8a" },
      { label: "Unresolved issues", value: records ? String(records.filter((item) => item.kind === "issue" && item.status !== "Resolved").length) : "—",
        icon: <ShieldAlert className="size-4" />, accent: "#a56428" },
    ]} />
    <section className="card overflow-hidden" aria-label={title}>
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label={`Search ${title}`}
          placeholder={kind ? "Search records or products" : "Search products, CAS numbers, or grades"}>
          {kind && <select aria-label="Quality record status" className="select w-auto py-2 text-[11.5px]"
            value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            {qualityRecordStatuses[kind].map((value) => <option key={value}>{value}</option>)}
          </select>}
        </SearchFilters>
        <nav aria-label="Quality Control sections">
          <Tabs items={tabs} value={section} layoutId="quality-control-tabs" onChange={(id) => {
            if (id === section) return;
            router.push(id === "incoming-inspection" ? "/quality-control" : `/quality-control?section=${id}`, { scroll: false });
          }} />
        </nav>
      </div>
      {loadError ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{loadError}</p>
        {kind && <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>}
      </div> : loading ? <p role="status" className="p-4 text-sm text-muted">Loading quality records...</p>
        : !rows.length ? <div className="p-4"><EmptyState title={term || status !== "all" ? "No matching records" : `No ${title.toLowerCase()} yet`} /></div>
        : <div role="region" aria-label={`${title} table`} tabIndex={0} className="overflow-x-auto focus-visible:outline-emerald">
          <table className="data-table min-w-[45rem]">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(({ id, cells }) => <tr key={id}>
              {cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
      {!loading && !loadError && <Pagination label={`${title} pages`} {...pagination}
        summary={pagination.total > 0
          ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching {kind ? "records" : "products"}</>
          : kind ? "0 matching records" : "0 matching products"} />}
    </section>
    {kind && form && (form.readOnly || isAdmin) && <QualityRecordForm kind={kind} products={products} {...form} onClose={() => setForm(undefined)}
      onSaved={(saved) => {
        setRecords((items) => [saved, ...(items ?? []).filter(({ id }) => id !== saved.id)].sort(sortRecords));
        if (!form.record) { setSearch(""); setStatus("all"); pagination.onPageChange(1); }
        setForm(undefined);
        if (saved.arrival?.releasedAt) void reloadWorkspace();
        toast({ title: saved.arrival?.releasedAt ? "QC passed. Warehouse stock released." : `${number(saved)} saved` });
      }} />}
    {isAdmin && editingProduct && <AddProductModal open product={editingProduct} onClose={() => setEditingProduct(undefined)} />}
    {isAdmin && deleteTarget && <Modal open size="sm" title={`Delete ${number(deleteTarget)}?`} description={deleteTarget.subject}
      onClose={() => { if (!deletionPending.current) setDeleteTarget(undefined); }}
      footer={<><button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
        <button type="button" className="btn-primary" disabled={deleting} onClick={() => void remove()}>{deleting ? "Deleting..." : "Delete record"}</button></>}>
      <p className="text-sm text-muted">This permanently removes the quality record.</p>
      {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
    </Modal>}
  </div>;
}

function QualityRecordForm({ kind, products, record, readOnly = false, onClose, onSaved }: {
  kind: QualityRecordKind;
  products: Product[];
  record?: QualityRecord;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: (saved: QualityRecord) => void;
}) {
  const [productId, setProductId] = useState(record?.productId ?? "");
  const [batch, setBatch] = useState(record?.batch ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const today = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || readOnly) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    const input: QualityRecordInput = {
      kind, productId, subject: read("subject"), status: read("status"), checkedOn: read("checkedOn"),
      batch: batch.trim(), reference: read("reference"), notes: read("notes"), correctiveAction: read("correctiveAction"),
    };
    pending.current = true;
    setBusy(true);
    setError("");
    try { onSaved(await saveQualityRecord(input, record?.id)); }
    catch (cause) { setError(errorText(cause)); }
    finally { pending.current = false; setBusy(false); }
  }

  return <Modal open size="lg" title={record ? number(record) : addLabels[kind]} description={record ? `Recorded by ${record.recordedBy}` : undefined}
    onClose={() => { if (!pending.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={busy || readOnly} className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Subject
          <input className="input" name="subject" required maxLength={200} defaultValue={record?.subject} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Product
          <select className="select min-w-0" disabled={Boolean(record?.purchaseItemId)} required value={productId} onChange={(event) => {
            setProductId(event.target.value);
            setBatch(products.find(({ id }) => id === event.target.value)?.lotNumber ?? "");
          }}>
            <option value="">Select product</option>
            {record && !products.some(({ id }) => id === record.productId) && <option value={record.productId}>{record.productName} ({record.sku})</option>}
            {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
          </select>
        </label>
        {record?.arrival && <p className="rounded-lg bg-paper p-3 text-sm sm:col-span-2">{record.arrival.warehouse} / Qty {record.arrival.quantity} / Expiry {record.arrival.lot?.expiresOn || "-"} / Retest {record.arrival.lot?.retestOn || "-"}</p>}
        <label className="grid gap-1 text-sm font-semibold">Batch or lot
          <input className="input" maxLength={120} readOnly={Boolean(record?.purchaseItemId)} value={batch} onChange={(event) => setBatch(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Date
          <input className="input" name="checkedOn" type="date" max="9999-12-31" required defaultValue={record?.checkedOn ?? today} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Status
          <select className="select" name="status" defaultValue={record?.status ?? qualityRecordStatuses[kind][0]}>
            {qualityRecordStatuses[kind].map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Source reference
          <input className="input" name="reference" readOnly={Boolean(record?.purchaseItemId)} maxLength={160} defaultValue={record?.reference ?? ""} placeholder="Purchase order, sample, or case reference" />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Observations
          <textarea className="input" name="notes" rows={3} maxLength={4000} defaultValue={record?.notes ?? ""} />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Corrective action
          <textarea className="input" name="correctiveAction" rows={3} maxLength={4000} defaultValue={record?.correctiveAction ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{readOnly ? "Close" : "Cancel"}</button>
        {!readOnly && <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : record ? "Save changes" : addLabels[kind]}</button>}
      </div>
    </form>
  </Modal>;
}
