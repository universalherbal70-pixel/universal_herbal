"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { warehouseLocations } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import {
  productReturnCreditStatuses,
  productReturnStockStatuses,
  type Product,
  type ProductReturn,
  type ProductReturnKind,
  type ProductReturnOptions,
} from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { SearchFilters } from "@/components/ui/search-filters";
import { useToast } from "@/components/ui/toast";
import { createProductReturn, deleteProductReturn, getProductReturnOptions, listProductReturns, productReturnAttachmentUrl, updateProductReturnStatus } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const tabs = [{ id: "customer", label: "Customer Returns" }, { id: "supplier", label: "Supplier Returns" }];
const number = (record: ProductReturn) => `RET-${String(record.number).padStart(3, "0")}`;
const date = (value: string) => formatDate(`${value}T00:00:00`);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";
const maxUploadBytes = 10 * 1024 * 1024;

export function ProductReturns({ supplierOnly = false, embedded = false, workflowSearch, receiptReference, toolbar, sectionTabs, viewFilter, onQueuesChanged }: { supplierOnly?: boolean; embedded?: boolean; workflowSearch?: string; receiptReference?: string; toolbar?: ReactNode; sectionTabs?: ReactNode; viewFilter?: ReactNode; onQueuesChanged?: () => void }) {
  const { state } = useCrm();
  const { toast } = useToast();
  const [kind, setKind] = useState<ProductReturnKind>(supplierOnly ? "supplier" : "customer");
  const [records, setRecords] = useState<ProductReturn[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [creating, setCreating] = useState(Boolean(receiptReference));
  const [viewing, setViewing] = useState<string>();
  const [search, setSearch] = useState("");
  const term = (workflowSearch ?? search).trim().toLowerCase();
  const matching = (records ?? []).filter((record) => record.kind === kind &&
    [number(record), record.party, record.originalDocument, record.linkedDocumentLabel, ...record.lines.map((line) => line.productName)]
      .some((value) => value?.toLowerCase().includes(term)));
  const pagination = usePagination(matching, JSON.stringify([kind, term]));
  const selected = records?.find((record) => record.id === viewing);

  useEffect(() => {
    const controller = new AbortController();
    listProductReturns(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setRecords(items); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const returnForm = creating && <ReturnForm receiptReference={receiptReference} initialKind={kind} supplierOnly={supplierOnly} embedded={embedded} products={state.products} customers={state.customers.map((customer) => customer.company || customer.name)}
    onClose={() => setCreating(false)} onSaved={(record) => {
      const updated = [record, ...(records ?? []).filter((item) => item.id !== record.id)]
        .sort((a, b) => b.returnedOn.localeCompare(a.returnedOn) || b.number - a.number);
      setRecords(updated);
      onQueuesChanged?.();
      setKind(record.kind);
      setCreating(false);
      if (supplierOnly) {
        const index = [record, ...matching.filter(({ id }) => id !== record.id)].sort((a, b) => b.returnedOn.localeCompare(a.returnedOn) || b.number - a.number).findIndex(({ id }) => id === record.id);
        const pageSize = pagination.pageSize;
        pagination.onPageChange(Math.floor(index / pageSize) + 1);
      } else {
        setViewing(record.id);
      }
      toast({ title: `${number(record)} created` });
    }} />;

  if (supplierOnly && returnForm) return returnForm;

  return <div className="space-y-5">
    <PageHeader eyebrow={supplierOnly ? "ERP / Purchasing" : "Inventory / Adjustments & Returns"} title={supplierOnly ? "Purchase Returns" : "Product Returns"}
      titleAs={embedded ? "h2" : "h1"}
      description={supplierOnly ? "Record goods sent back to suppliers and track stock and credit statuses." : undefined}
      actions={<button type="button" className="btn-primary" disabled={supplierOnly && !records} onClick={() => setCreating(true)}>
        <Plus className="size-4" /> {supplierOnly ? "Create Purchase Return" : "New return"}
      </button>} />
    {!supplierOnly && !sectionTabs && <Tabs items={tabs.map((tab) => ({ ...tab, count: records?.filter((record) => record.kind === tab.id).length }))}
      value={kind} onChange={(value) => setKind(value as ProductReturnKind)} layoutId="product-return-type" className="w-fit max-w-full" />}
    <section className="card overflow-hidden" aria-label={kind === "customer" ? "Customer returns" : "Supplier returns"}>
      {toolbar}
      {sectionTabs && <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label="Search returns" placeholder="Search return, product or original document">
          {viewFilter}
          <select aria-label="Return type" className="select w-auto max-w-full py-2 text-[11.5px]" value={kind} onChange={(event) => setKind(event.target.value as ProductReturnKind)}>
            {tabs.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </SearchFilters>
        {sectionTabs}
      </div>}
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !records ? <p className="p-4 text-sm text-muted" role="status">Loading returns...</p> : matching.length ? <>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[860px]">
            <thead><tr>{["Return No.", "Date", supplierOnly ? "Supplier" : "Customer / Vendor", "Linked Document", ...(supplierOnly ? ["Returned items", "Warehouse"] : []), ...(workflowSearch === undefined ? ["Stock Status", "Credit Status"] : []), "Action"].map((title) =>
              <th scope="col" key={title}>{title}</th>)}</tr></thead>
            <tbody>{pagination.items.map((record) => <tr className="hover:bg-paper" key={record.id}>
              <td className="whitespace-nowrap font-semibold text-ink">{supplierOnly
                ? <button type="button" className="text-forest hover:underline" onClick={() => setViewing(record.id)}>{number(record)}</button>
                : number(record)}</td>
              <td className="whitespace-nowrap">{date(record.returnedOn)}</td>
              <td>{record.party}</td>
              <td>
                <span className="block font-medium text-ink">{record.originalDocument}</span>
                {record.linkedDocumentLabel && <span className="block text-xs text-muted">{record.linkedDocumentLabel}</span>}
              </td>
              {supplierOnly && <>
                <td>
                  <span className="block max-w-52 truncate" title={record.lines.map((line) => line.productName).join(", ")}>
                    {record.lines[0]?.productName ?? "—"}{record.lines.length > 1 && ` +${record.lines.length - 1}`}
                  </span>
                  <span className="text-xs text-muted">{record.lines.reduce((total, line) => total + line.quantity, 0)} units</span>
                </td>
                <td>{record.warehouse}</td>
              </>}
              {workflowSearch === undefined && <><td><span className="chip bg-paper text-ink">{record.stockStatus}</span></td>
              <td><span className={`chip ${record.creditStatus === "Pending" ? "bg-amber-50 text-amber-800" : "bg-mint text-forest"}`}>{record.creditStatus}</span></td></>}
              <td><div className="flex items-center gap-2">
                <button type="button" className="btn-secondary" aria-label={`View ${number(record)}`} onClick={() => setViewing(record.id)}>View <ArrowRight className="size-3.5" /></button>
                <ReturnAdminActions record={record}
                  onSaved={(updated) => setRecords((items) => items?.map((item) => item.id === updated.id ? updated : item))}
                  onDeleted={() => {
                    setRecords((items) => items?.filter(({ id }) => id !== record.id));
                    onQueuesChanged?.();
                  }} />
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pagination label={supplierOnly ? "Purchase return pages" : "Product return pages"} {...pagination}
          summary={supplierOnly || sectionTabs
            ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} {supplierOnly ? "purchase returns" : "matching returns"}</>
            : undefined} />
      </> : <div className="p-5"><EmptyState title={term ? "No matching returns" : kind === "customer" ? "No customer returns yet" : "No supplier returns yet"} /></div>}
    </section>
    {returnForm}
    {selected && <ReturnDetails key={selected.id} record={selected} onClose={() => setViewing(undefined)} />}
  </div>;
}

type DraftLine = { id: number; productId: string; batch: string; quantity: string };
const blankLine = (id: number): DraftLine => ({ id, productId: "", batch: "", quantity: "1" });

function ReturnForm({ initialKind, supplierOnly, embedded, products, customers, receiptReference, onClose, onSaved }: {
  initialKind: ProductReturnKind;
  supplierOnly: boolean;
  embedded: boolean;
  products: Product[];
  customers: string[];
  onClose: () => void;
  receiptReference?: string;
  onSaved: (record: ProductReturn) => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const [lines, setLines] = useState([blankLine(0)]);
  const [options, setOptions] = useState<ProductReturnOptions>();
  const [optionsError, setOptionsError] = useState("");
  const [optionsAttempt, retryOptions] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nextLineId = useRef(1);
  const requestId = useRef<string | null>(null);
  const customerReturn = kind === "customer";
  const parties = customerReturn ? customers : options?.vendors ?? [];
  const warehouses = [...new Set([...warehouseLocations, ...products.map((product) => product.warehouse).filter(Boolean)])];

  useEffect(() => {
    const controller = new AbortController();
    getProductReturnOptions(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setOptions(data); },
      (cause) => { if (!controller.signal.aborted) setOptionsError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [optionsAttempt]);

  function changeLine(id: number, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...patch } : line));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const files = form.getAll("files").filter((value): value is File => typeof value !== "string" && value.size > 0);
    if (files.length > 5 || files.reduce((total, file) => total + file.size, 0) > maxUploadBytes) {
      setError("Choose up to five attachments totaling 10 MB or less.");
      return;
    }
    requestId.current ??= crypto.randomUUID();
    setBusy(true);
    setError("");
    try {
      onSaved(await createProductReturn({
        requestId: requestId.current, kind, returnedOn: read("returnedOn"), party: read("party"),
        warehouse: read("warehouse"), originalDocument: read("originalDocument"),
        linkedDocumentId: read("linkedDocumentId") || undefined, reference: read("reference") || undefined,
        notes: read("notes") || undefined,
        lines: lines.map(({ productId, batch, quantity }) => ({ productId, batch: batch.trim(), quantity: Number(quantity) })),
      }, files));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const form = <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {!supplierOnly && <label className="grid gap-1 text-xs font-semibold">Return type
          <select className="select" value={kind} onChange={(event) => setKind(event.target.value as ProductReturnKind)}>
            <option value="customer">Customer return</option><option value="supplier">Supplier return</option>
          </select>
        </label>}
        <label className="grid gap-1 text-xs font-semibold">Return date
          <input className="input" name="returnedOn" type="date" required
            defaultValue={new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date())} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">{customerReturn ? "Customer" : "Vendor"}
          <input key={kind} className="input" name="party" list="return-parties" required maxLength={160} />
          <datalist id="return-parties">{[...new Set(parties)].map((party) => <option key={party} value={party} />)}</datalist>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Warehouse
          <input className="input" name="warehouse" list="return-warehouses" required maxLength={120} />
          <datalist id="return-warehouses">{warehouses.map((warehouse) => <option key={warehouse} value={warehouse} />)}</datalist>
        </label>
        <label className="grid gap-1 text-xs font-semibold">{customerReturn ? "Original shipment" : "Original goods receipt"}
          <input key={kind} className="input" name="originalDocument" defaultValue={receiptReference} placeholder={customerReturn ? "Shipment reference" : "Goods receipt reference"} required maxLength={160} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">{customerReturn ? "Linked customer invoice" : "Linked supplier bill"}
          <select key={kind} className="select min-w-0" name="linkedDocumentId" defaultValue="" disabled={!options || busy}>
            <option value="">{options ? "None selected" : optionsError ? "Documents unavailable" : "Loading documents..."}</option>
            {options?.documents.filter((doc) => doc.kind === kind).map((doc) => <option key={doc.id} value={doc.id}>{doc.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Return reference <input className="input" name="reference" maxLength={160} placeholder="Optional" /></label>
        <label className="grid gap-1 text-xs font-semibold">Attachments
          <input className="input min-w-0" name="files" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.bmp,.doc,.docx,.xls,.xlsx,.ppt,.pptx" />
          <span className="text-[11px] font-normal text-muted">Up to five files, 10 MB total.</span>
        </label>
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Notes
          <textarea className="input" name="notes" rows={3} maxLength={4000} placeholder="Optional" />
        </label>
      </fieldset>
      {optionsError && <div className="flex flex-wrap items-center gap-2 text-sm text-clay" role="alert">
        {optionsError} <button type="button" className="btn-secondary" onClick={() => { setOptionsError(""); retryOptions((value) => value + 1); }}>Retry document lookup</button>
      </div>}
      <fieldset disabled={busy} className="space-y-3">
        <legend className="section-title">Products and batches</legend>
        {lines.map((line, index) => <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_auto]">
          <label className="grid gap-1 text-xs font-semibold">Product
            <select className="select min-w-0" value={line.productId} aria-label={`Product on line ${index + 1}`} required onChange={(event) => {
              const product = products.find((item) => item.id === event.target.value);
              changeLine(line.id, { productId: event.target.value, batch: product?.lotNumber ?? "" });
            }}>
              <option value="">Select product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold">Batch / lot
            <input className="input min-w-0" value={line.batch} aria-label={`Batch on line ${index + 1}`} required maxLength={120}
              onChange={(event) => changeLine(line.id, { batch: event.target.value })} />
          </label>
          <label className="grid gap-1 text-xs font-semibold">Quantity
            <input className="input min-w-0" type="number" value={line.quantity} aria-label={`Quantity on line ${index + 1}`} min={1} max={1000000} step={1} required
              onChange={(event) => changeLine(line.id, { quantity: event.target.value })} />
          </label>
          <button type="button" className="icon-btn" aria-label={`Remove line ${index + 1}`} disabled={lines.length === 1}
            onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))}><Trash2 className="size-4" /></button>
        </div>)}
        <button type="button" className="btn-secondary" disabled={lines.length >= 100} onClick={() => {
          const line = blankLine(nextLineId.current++);
          setLines((current) => [...current, line]);
        }}><Plus className="size-4" /> Add product or batch</button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        {!supplierOnly && <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : supplierOnly ? "Create Purchase Return" : "Save return"}</button>
      </div>
    </form>;

  if (supplierOnly) return <div className="space-y-4">
    <div className="flex items-start gap-3">
      <button type="button" className="icon-btn mt-0.5 shrink-0" aria-label="Back to Purchase Returns" onClick={onClose} disabled={busy}>
        <ArrowLeft aria-hidden="true" className="size-4" />
      </button>
      <PageHeader eyebrow="ERP / Purchasing" title="Create Purchase Return" titleAs={embedded ? "h2" : "h1"} />
    </div>
    <section className="card p-5 sm:p-6" aria-label="Purchase return details">{form}</section>
  </div>;

  return <Modal open title="New product return" size="lg" onClose={() => { if (!busy) onClose(); }}>
    {form}
  </Modal>;
}

export function ReturnAdminActions({ record, onSaved, onDeleted }: {
  record: ProductReturn; onSaved: (record: ProductReturn) => void; onDeleted: () => void;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const [action, setAction] = useState<"edit" | "delete">();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const deleting = useRef(false);
  if (user?.role !== "admin") return null;

  async function remove() {
    if (deleting.current) return;
    deleting.current = true;
    setPending(true);
    setError("");
    try {
      await deleteProductReturn(record.id);
      setAction(undefined);
      onDeleted();
      toast({ title: `${number(record)} deleted` });
    } catch (cause) { setError(errorText(cause)); }
    finally { deleting.current = false; setPending(false); }
  }

  return <div className="flex items-center gap-1">
    <button type="button" className="icon-btn size-8" aria-label={`Edit ${number(record)}`} title="Edit return statuses" onClick={() => setAction("edit")}>
      <Pencil aria-hidden="true" className="size-3.5" />
    </button>
    <button type="button" className="icon-btn size-8 text-clay" aria-label={`Delete ${number(record)}`}
      title={record.creditStatus === "Pending" ? "Delete return" : "Only returns with pending credit can be deleted"}
      disabled={record.creditStatus !== "Pending"} onClick={() => { setError(""); setAction("delete"); }}>
      <Trash2 aria-hidden="true" className="size-3.5" />
    </button>
    {action === "edit" && createPortal(<ReturnDetails record={record} onClose={() => setAction(undefined)} onSaved={(updated) => {
      setAction(undefined);
      onSaved(updated);
      toast({ title: "Return statuses updated" });
    }} />, document.body)}
    {action === "delete" && createPortal(<Modal open size="sm" title={`Delete ${number(record)}?`} onClose={() => { if (!pending) setAction(undefined); }}
      footer={<><button type="button" className="btn-secondary" disabled={pending} onClick={() => setAction(undefined)}>Cancel</button>
        <button type="button" className="btn-secondary text-clay" disabled={pending} onClick={() => void remove()}>{pending ? "Deleting..." : "Delete return"}</button></>}>
      <p className="text-sm text-muted">This removes the return record and its attachments.</p>
      {error && <p role="alert" className="mt-2 text-sm text-clay">{error}</p>}
    </Modal>, document.body)}
  </div>;
}

function ReturnDetails({ record, onClose, onSaved }: { record: ProductReturn; onClose: () => void; onSaved?: (record: ProductReturn) => void }) {
  const [stockStatus, setStock] = useState(record.stockStatus);
  const [creditStatus, setCredit] = useState(record.creditStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !onSaved) return;
    setBusy(true);
    setError("");
    try { onSaved(await updateProductReturnStatus(record.id, { stockStatus, creditStatus })); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return <Modal open size="lg" title={number(record)} description={record.kind === "customer" ? "Customer return" : "Supplier return"}
    onClose={() => { if (!busy) onClose(); }}>
    <div className="space-y-5">
      {record.kind === "supplier" && productReturnStockStatuses.supplier.slice(1).some((status) => status === record.stockStatus) &&
        <Link href={`/logistics?section=purchase-return-dispatch&search=${number(record)}`} className="btn-secondary">
          View in Logistics
        </Link>}
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {[[record.kind === "customer" ? "Customer" : "Vendor", record.party], ["Return date", date(record.returnedOn)],
          ["Warehouse", record.warehouse], ["Original document", record.originalDocument],
          ["Linked invoice or bill", record.linkedDocumentLabel], ["Return reference", record.reference]].map(([label, value]) =>
          <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="break-words font-medium">{value ?? "-"}</dd></div>)}
        {record.notes && <div className="col-span-2"><dt className="text-xs text-muted">Notes</dt><dd className="whitespace-pre-wrap break-words">{record.notes}</dd></div>}
      </dl>
      <section className="overflow-x-auto rounded-xl border border-line" aria-label="Returned products and batches">
        <table className="data-table min-w-[390px]">
          <thead><tr>{["Product", "SKU", "Batch / lot", "Quantity"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{record.lines.map((line) => <tr key={line.id}><td>{line.productName}</td><td>{line.sku}</td><td>{line.batch}</td><td>{line.quantity}</td></tr>)}</tbody>
        </table>
      </section>
      {record.attachments.length > 0 && <section aria-label="Attachments" className="space-y-2">
        <h3 className="section-title">Attachments</h3>
        {record.attachments.map((file) => <a key={file.id} href={productReturnAttachmentUrl(record.id, file.id)}
          className="flex w-fit items-center gap-2 break-all text-sm font-semibold text-forest hover:underline">
          <Download className="size-4 shrink-0" /> {file.name}
        </a>)}
      </section>}
      {onSaved ? <form onSubmit={submit} className="space-y-3 border-t border-line pt-4">
        <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
          <label className="grid gap-1 text-xs font-semibold">Stock status
            <select className="select" value={stockStatus} onChange={(event) => setStock(event.target.value)}>
              {productReturnStockStatuses[record.kind].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold">Credit status
            <select className="select" value={creditStatus} onChange={(event) => setCredit(event.target.value)}>
              {productReturnCreditStatuses[record.kind].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end"><button className="btn-primary" type="submit"
          disabled={busy || (stockStatus === record.stockStatus && creditStatus === record.creditStatus)}>Save statuses</button></div>
      </form> : <p className="text-sm text-muted">{record.stockStatus} · Credit {record.creditStatus}</p>}
    </div>
  </Modal>;
}
