"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { nextPurchaseRequestStatus, type PurchasingRecord, type PurchasingRecordInput, type PurchasingRecordKind } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { createPurchaseOrderFromQuotation, deletePurchasingRecord, listPurchasingRecords, savePurchasingRecord } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { isOpenPurchaseRequest, isOpenSupplierQuotation, unlinkedPurchasingSources } from "@/lib/purchasing-queues";

const prefixes = { requests: "PR", rfq: "RFQ", "supplier-quotations": "SQ" };
const createTitles = { requests: "Create Purchase Request", rfq: "Create Request for Quotation", "supplier-quotations": "Create Supplier Quotation" };
const recordLabels = { requests: "purchase requests", rfq: "RFQs", "supplier-quotations": "supplier quotations" };
const descriptions = {
  requests: "Create and track internal purchase requests.",
  rfq: "Track quotation requests and their linked purchase requests.",
  "supplier-quotations": "Compare supplier prices, validity dates, and linked RFQs.",
};
const recordNumber = (kind: PurchasingRecordKind, number: number) => `${prefixes[kind]}-${String(number).padStart(4, "0")}`;
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not save purchasing record.";

export function PurchasingRecords({ kind, allRequests, title, search, onAdvance, toolbar, onQueuesChanged }: {
  kind: PurchasingRecordKind;
  allRequests: boolean;
  title: string;
  search: string;
  toolbar: ReactNode;
  onQueuesChanged: () => void;
  onAdvance: (section: PurchasingRecordKind | "purchase-orders", search?: string) => void;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const [records, setRecords] = useState<PurchasingRecord[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [dialog, setDialog] = useState<{ item?: PurchasingRecord; convert?: PurchasingRecord }>();
  const [deleteTarget, setDeleteTarget] = useState<PurchasingRecord>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);
  const conversionPending = useRef(new Set<string>());
  const [converting, setConverting] = useState<string[]>([]);
  const requests = kind === "requests";
  const quotations = kind === "supplier-quotations";
  const recordLabel = recordLabels[kind];
  const sourceKind = requests ? undefined : quotations ? "rfq" : "requests";
  const allRecords = records ?? [];
  const sources = allRecords.filter((record) => record.kind === sourceKind &&
    (sourceKind !== "requests" || record.status === "Approved" || record.id === dialog?.item?.sourceId));
  const query = search.trim().toLowerCase();
  const readySources = unlinkedPurchasingSources(sources, allRecords, kind).filter((record) =>
    [recordNumber(record.kind, record.number), record.subject, record.supplier].some((value) => value?.toLowerCase().includes(query)));
  const visible = allRecords.filter((item) => item.kind === kind &&
    (requests ? allRequests || isOpenPurchaseRequest(item) : query || isOpenSupplierQuotation(item)) &&
    [recordNumber(kind, item.number), item.subject, item.createdByName, item.reference, item.supplier, item.notes,
      sourceKind && item.sourceNumber != null ? recordNumber(sourceKind, item.sourceNumber) : null]
      .some((value) => value?.toLowerCase().includes(query)),
  );
  const pagination = usePagination([...readySources, ...visible], JSON.stringify([kind, query]));
  const canCreate = !!user && (user.role === "admin" || requests);
  const isAdmin = user?.role === "admin";
  const canEdit = !!user && (isAdmin || (requests && dialog?.item?.createdBy === user.id));
  const headings = requests
    ? ["Number", "Product or material", "Requested by", "Needed by", "Action"]
    : ["Number", "Subject", "Supplier", quotations ? "Linked RFQ" : "Linked purchase request", "Reference",
      quotations ? "Valid until" : "Due date", ...(quotations ? ["Amount", "Purchase order"] : []), "Action"];

  useEffect(() => {
    const controller = new AbortController();
    listPurchasingRecords(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setRecords(items); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  function saveRecord(saved: PurchasingRecord) {
    const convertedId = dialog?.item || saved.kind !== "rfq" ? null : saved.sourceId;
    setRecords((items) => [saved, ...(items ?? []).filter((item) => item.id !== saved.id).map((item) =>
      item.id === convertedId ? { ...item, status: "Converted to RFQ / PO" } : item)].sort((a, b) => b.number - a.number));
    if (!dialog?.item) {
      pagination.onPageChange(1);
      toast({ title: `${recordNumber(saved.kind, saved.number)} created` });
    }
    setDialog(undefined);
    onQueuesChanged();
    if (saved.kind === "requests" && saved.status === "Approved") onAdvance("rfq", recordNumber("requests", saved.number));
    if (saved.kind === "rfq" && !dialog?.item) onAdvance("supplier-quotations", recordNumber("rfq", saved.number));
  }

  async function removeRecord() {
    if (user?.role !== "admin" || !deleteTarget || deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await deletePurchasingRecord(deleteTarget.id);
      onQueuesChanged();
      setRecords((items) => items?.filter(({ id }) => id !== deleteTarget.id));
      if (deleteTarget.kind === "rfq" && deleteTarget.sourceId) retry((value) => value + 1);
      setDeleteTarget(undefined);
      toast({ title: `${recordNumber(kind, deleteTarget.number)} deleted` });
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete this record.");
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  async function createOrder(quotation: PurchasingRecord) {
    if (user?.role !== "admin" || conversionPending.current.has(quotation.id)) return;
    conversionPending.current.add(quotation.id);
    setConverting((ids) => [...ids, quotation.id]);
    try {
      const order = await createPurchaseOrderFromQuotation(quotation.id);
      onQueuesChanged();
      setRecords((items) => items?.map((item) => item.id === quotation.id
        ? { ...item, purchaseOrder: { id: order.id, number: order.number } } : item));
      toast({ title: "Purchase order ready", description: order.number });
      onAdvance("purchase-orders", order.number);
    } catch (cause) {
      toast({ title: "Could not create purchase order", description: errorText(cause), tone: "error" });
    } finally {
      conversionPending.current.delete(quotation.id);
      setConverting((ids) => ids.filter((id) => id !== quotation.id));
    }
  }

  if (dialog && !dialog.item) {
    return dialog.convert
      ? <RecordForm kind={kind} canEdit={isAdmin} isAdmin={isAdmin} sourceKind={sourceKind} sources={[dialog.convert]}
        conversionSource={dialog.convert} onClose={() => setDialog(undefined)} onSaved={saveRecord} />
      : <RecordForm kind={kind} canEdit={canCreate} isAdmin={isAdmin} sourceKind={sourceKind} sources={sources}
        onClose={() => setDialog(undefined)} onSaved={saveRecord} />;
  }

  function recordCells(item: PurchasingRecord) {
    if (item.kind !== kind) {
      const linkedNumber = recordNumber(item.kind, item.number);
      return [
        <span key="new">{quotations ? "Awaiting quotation" : "Ready for RFQ"}</span>,
        item.subject,
        item.supplier || "—",
        linkedNumber,
        item.reference || "—",
        item.dueOn ? formatDate(`${item.dueOn}T00:00:00`) : "—",
        ...(quotations ? ["—", "—"] : []),
        isAdmin ? <button key="action" type="button" className="btn-secondary h-8 whitespace-nowrap rounded-lg px-3 py-0 text-xs shadow-none" onClick={() => setDialog({ convert: item })}>
          {quotations ? "Record quotation" : "Create RFQ"}
        </button> : "—",
      ];
    }

    const open = () => setDialog({ item });
    return [
      <><button type="button" className="font-semibold text-forest hover:underline" onClick={open}>{recordNumber(kind, item.number)}</button>
        <p className="text-[10px] text-muted">{formatDate(item.createdAt)}</p></>,
      item.subject,
      requests ? item.createdByName : item.supplier || "—",
      ...(!requests ? [sourceKind && item.sourceNumber != null ? recordNumber(sourceKind, item.sourceNumber) : "—",
        item.reference || "—"] : []),
      item.dueOn ? formatDate(`${item.dueOn}T00:00:00`) : "—",
      ...(quotations ? [item.amountCents == null ? "—" : currency(item.amountCents / 100)] : []),
      ...(quotations ? [item.purchaseOrder
        ? <Link className="font-semibold text-forest hover:underline" href={`/purchasing?section=purchase-orders&search=${encodeURIComponent(item.purchaseOrder.number)}`}>
          {item.purchaseOrder.number}
        </Link>
        : user?.role === "admin" && item.status === "Received"
          ? <button type="button" className="btn-secondary h-8 whitespace-nowrap rounded-lg px-3 py-0 text-xs shadow-none" disabled={converting.includes(item.id)}
            aria-label={`Create PO for ${recordNumber(kind, item.number)}`} onClick={() => void createOrder(item)}>
            {converting.includes(item.id) ? "Creating..." : "Create PO"}
          </button> : "-"] : []),
      isAdmin ? <div key="actions" className="flex flex-wrap items-center justify-end gap-2 lg:flex-nowrap">
        {requests && nextPurchaseRequestStatus(item.status, isAdmin) && (
          <button type="button" className="btn-secondary h-8 gap-1.5 whitespace-nowrap rounded-lg border-transparent bg-mint px-3 py-0 text-xs text-forest shadow-none hover:border-forest/20"
            onClick={open}>Review request <ArrowRight aria-hidden="true" className="size-3.5" /></button>
        )}
        {requests && item.status === "Approved" && (
          <button type="button" className="btn-secondary h-8 gap-1.5 whitespace-nowrap rounded-lg border-transparent bg-mint px-3 py-0 text-xs text-forest shadow-none hover:border-forest/20"
            onClick={() => onAdvance("rfq", recordNumber("requests", item.number))}>Open RFQ <ArrowRight aria-hidden="true" className="size-3.5" /></button>
        )}
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" className="icon-btn size-8 rounded-lg" title="Edit record" aria-label={`Edit ${recordNumber(kind, item.number)}`} onClick={open}>
            <Pencil aria-hidden="true" className="size-3.5" />
          </button>
          <button type="button" className="icon-btn size-8 rounded-lg text-clay hover:border-clay/30 hover:bg-clay/10 hover:text-clay" title="Delete record" aria-label={`Delete ${recordNumber(kind, item.number)}`}
            onClick={() => { setDeleteError(""); setDeleteTarget(item); }}>
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div> : <button type="button" className="btn-secondary h-8 rounded-lg px-3 py-0 text-xs shadow-none" onClick={open}>
        {requests && item.createdBy === user?.id ? "Edit" : "View"} <ArrowRight aria-hidden="true" className="size-3.5" />
      </button>,
    ];
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Purchasing" title={title} titleAs="h2" description={descriptions[kind]} actions={canCreate && <button type="button"
      className="btn-primary" disabled={!records} onClick={() => setDialog({})}>
      <Plus className="size-4" /> {createTitles[kind]}
    </button>} />
    <section className="card overflow-hidden" aria-label={title}>
      {toolbar}
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !records ? <p className="p-4 text-sm text-muted" role="status">Loading purchasing records...</p>
        : !pagination.total ? <div className="p-4"><EmptyState title={query ? `No matching ${recordLabel}`
          : allRequests ? "No purchase requests yet" : `No ${recordLabel} at this stage`} /></div>
        : <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="data-table min-w-[740px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3 [&_tr>:last-child]:w-px [&_tr>:last-child]:text-right">
              <thead><tr>{headings.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((item) => <tr key={item.id}>
                {recordCells(item).map((cell, index) => <td key={headings[index]}>{cell}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
            {pagination.items.map((item) => <li key={item.id} className="min-w-0 rounded-xl border border-line bg-surface p-3">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {recordCells(item).map((cell, index) => <div key={headings[index]} className={index === 1 || headings[index] === "Action" ? "col-span-2 min-w-0" : "min-w-0"}>
                  <dt className={headings[index] === "Action" ? "sr-only" : "text-xs text-muted"}>{headings[index]}</dt>
                  <dd className="break-words">{cell}</dd>
                </div>)}
              </dl>
            </li>)}
          </ul>
          <Pagination label={`${title} pages`} {...pagination}
            summary={`Showing ${pagination.start}\u2013${pagination.end} of ${pagination.total} ${recordLabel}`} />
        </>}
    </section>
    {dialog && <RecordForm item={dialog.item} kind={kind} canEdit={canEdit} isAdmin={isAdmin} sourceKind={sourceKind} sources={sources}
      onClose={() => setDialog(undefined)} onSaved={saveRecord} />}
    {user?.role === "admin" && deleteTarget && <Modal open size="sm" title={`Delete ${recordNumber(kind, deleteTarget.number)}?`}
      description={deleteTarget.subject} onClose={() => { if (!deletionPending.current) setDeleteTarget(undefined); }}
      footer={<><button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
        <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeRecord()}>{deleting ? "Deleting..." : "Delete record"}</button></>}>
      <p className="text-sm text-muted">This permanently removes the purchasing record.</p>
      {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
    </Modal>}
  </div>;
}

function RecordForm({ kind, item, canEdit, isAdmin, sourceKind, sources, conversionSource, onClose, onSaved }: {
  kind: PurchasingRecordKind;
  item?: PurchasingRecord;
  canEdit: boolean;
  isAdmin: boolean;
  sourceKind?: PurchasingRecordKind;
  sources: PurchasingRecord[];
  conversionSource?: PurchasingRecord;
  onClose: () => void;
  onSaved: (item: PurchasingRecord) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const requests = kind === "requests";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || saving.current) return;
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const optional = (name: string) => read(name) || null;
    const amount = read("amount");
    const input: PurchasingRecordInput = {
      kind, subject: read("subject"), status: optional("status") ?? undefined,
      supplier: requests ? item?.supplier ?? null : optional("supplier"),
      sourceId: conversionSource?.id ?? (kind === "rfq" && item ? item.sourceId : optional("sourceId")),
      reference: requests ? item?.reference ?? null : optional("reference"),
      dueOn: optional("dueOn"), amountCents: amount ? Math.round(Number(amount) * 100) : null,
      notes: optional("notes"),
    };
    setError("");
    saving.current = true;
    setBusy(true);
    try { onSaved(await savePurchasingRecord(input, item?.id)); }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  const createTitle = createTitles[kind];
  const fullPage = !item;
  const currentStatus = item?.status;
  const nextStatus = kind === "requests" && item ? nextPurchaseRequestStatus(item.status, isAdmin) : undefined;
  const defaults = item ?? conversionSource;
  const form = <form className="space-y-4" onSubmit={submit}>
      {item && createTitle && <p className="text-sm text-muted">{kind === "requests" ? "Requested by" : "Created by"} {item.createdByName} · {formatDate(item.createdAt)}</p>}
      <fieldset disabled={busy || !canEdit} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">{requests ? "Product or material" : "Subject"}
          <input name="subject" className="input" maxLength={200} required defaultValue={defaults?.subject} />
        </label>
        {!requests && <label className="grid gap-1 text-xs font-semibold">Supplier
          <input name="supplier" className="input" maxLength={160} required={kind === "supplier-quotations"} defaultValue={defaults?.supplier ?? ""} />
        </label>}
        {sourceKind && <label className="grid gap-1 text-xs font-semibold">{sourceKind === "requests" ? "Linked purchase request" : "Linked RFQ"}
          <select name="sourceId" className="select" disabled={!!conversionSource || (kind === "rfq" && !!item)}
            defaultValue={conversionSource?.id ?? item?.sourceId ?? ""}>
            <option value="">None</option>
            {sources.map((source) => <option key={source.id} value={source.id}>{recordNumber(sourceKind, source.number)} | {source.subject}</option>)}
          </select>
        </label>}
        {!requests && <label className="grid gap-1 text-xs font-semibold">Reference
          <input name="reference" className="input" maxLength={160} defaultValue={defaults?.reference ?? ""} />
        </label>}
        <label className="grid gap-1 text-xs font-semibold">{requests ? "Needed by" : kind === "supplier-quotations" ? "Valid until" : "Due date"}
          <input name="dueOn" className="input" type="date" defaultValue={defaults?.dueOn ?? ""} />
        </label>
        {kind === "supplier-quotations" && <label className="grid gap-1 text-xs font-semibold">Quoted amount (INR)
          <input name="amount" className="input" type="number" min="0" max="21474836.47" step="0.01"
            defaultValue={item?.amountCents == null ? "" : item.amountCents / 100} />
        </label>}
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">{requests ? "Quantity and requirements" : "Notes"}
          <textarea name="notes" className="input" rows={4} maxLength={4000} defaultValue={defaults?.notes ?? ""}
            placeholder={requests ? "Enter quantity, unit, and any grade or packaging requirements" : undefined} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {!fullPage && <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{canEdit ? "Cancel" : "Close"}</button>}
        {canEdit && <button type="submit" className={nextStatus ? "btn-secondary" : "btn-primary"} disabled={busy}>
          {busy ? "Saving..." : fullPage ? createTitle : "Save record"}
        </button>}
        {canEdit && kind === "supplier-quotations" && item && !item.purchaseOrder && (
          currentStatus === "Received" ? <button type="submit" name="status" value="Declined" className="btn-secondary" disabled={busy}>Decline quotation</button>
            : <button type="submit" name="status" value="Received" className="btn-secondary" disabled={busy}>Make available for ordering</button>
        )}
        {canEdit && nextStatus && <button type="submit" name="status" value={nextStatus} className="btn-primary" disabled={busy}>
          Approve request
        </button>}
      </div>
    </form>;
  if (fullPage) return <div className="space-y-4">
    <div className="flex items-start gap-3">
      <button type="button" className="icon-btn mt-0.5 shrink-0" aria-label={`Back to ${recordLabels[kind]}`} disabled={busy} onClick={onClose}>
        <ArrowLeft aria-hidden="true" className="size-4" />
      </button>
      <PageHeader eyebrow="ERP / Purchasing" title={createTitle} titleAs="h2" />
    </div>
    <section className="card p-5 sm:p-6" aria-label="Purchasing record information">{form}</section>
  </div>;
  return <Modal open size="lg" title={recordNumber(kind, item.number)}
    onClose={() => { if (!saving.current) onClose(); }}>
    {form}
  </Modal>;
}
