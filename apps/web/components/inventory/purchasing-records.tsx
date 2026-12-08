"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { purchasingStatuses, type PurchasingRecord, type PurchasingRecordInput, type PurchasingRecordKind } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { listPurchasingRecords, savePurchasingRecord } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const prefixes = { requests: "PR", rfq: "RFQ", "supplier-quotations": "SQ" };
const singular = { requests: "purchase request", rfq: "request for quotation", "supplier-quotations": "supplier quotation" };
const recordNumber = (kind: PurchasingRecordKind, number: number) => `${prefixes[kind]}-${String(number).padStart(4, "0")}`;
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not save purchasing record.";

export function PurchasingRecords({ kind, title }: { kind: PurchasingRecordKind; title: string }) {
  const { user } = useCrm();
  const [records, setRecords] = useState<PurchasingRecord[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [dialog, setDialog] = useState<{ item?: PurchasingRecord }>();
  const entries = (records ?? []).filter((record) => record.kind === kind);
  const pagination = usePagination(entries, kind);
  const canCreate = !!user && (user.role === "admin" || kind === "requests");
  const canEdit = !!user && (!dialog?.item || user.role === "admin" || (kind === "requests" && dialog.item.createdBy === user.id));
  const sourceKind = kind === "rfq" ? "requests" : kind === "supplier-quotations" ? "rfq" : undefined;
  const sources = records?.filter((record) => record.kind === sourceKind) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    listPurchasingRecords(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setRecords(items); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP / Purchasing" title={title} actions={canCreate && <button type="button"
      className="btn-primary" disabled={!records} onClick={() => setDialog({})}>
      <Plus className="size-4" /> New {singular[kind]}
    </button>} />
    <section className="card overflow-hidden" aria-label={title}>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !records ? <p className="p-4 text-sm text-muted" role="status">Loading purchasing records...</p>
        : !entries.length ? <div className="p-4"><EmptyState title="No records yet" /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[740px]">
              <thead><tr>{["Number", "Subject", kind === "requests" ? "Requested by" : "Supplier", kind === "supplier-quotations" ? "Amount" : "Due date", "Status", "Action"]
                .map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((item) => <tr key={item.id}>
                <td className="whitespace-nowrap font-semibold">{recordNumber(kind, item.number)}</td>
                <td>{item.subject}</td>
                <td>{kind === "requests" ? item.createdByName : item.supplier || "-"}</td>
                <td className="whitespace-nowrap">{kind === "supplier-quotations"
                  ? item.amountCents == null ? "-" : currency(item.amountCents / 100)
                  : item.dueOn ? formatDate(`${item.dueOn}T00:00:00`) : "-"}</td>
                <td><span className="chip bg-paper text-ink">{item.status}</span></td>
                <td><button type="button" className="btn-secondary" onClick={() => setDialog({ item })}>View <ArrowRight className="size-3.5" /></button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <Pagination label={`${title} pages`} {...pagination} />
        </>}
    </section>
    {dialog && <RecordForm item={dialog.item} kind={kind} canEdit={canEdit} sourceKind={sourceKind} sources={sources}
      onClose={() => setDialog(undefined)} onSaved={(saved) => {
        setRecords((items) => [saved, ...(items ?? []).filter((item) => item.id !== saved.id)].sort((a, b) => b.number - a.number));
        setDialog(undefined);
      }} />}
  </div>;
}

function RecordForm({ kind, item, canEdit, sourceKind, sources, onClose, onSaved }: {
  kind: PurchasingRecordKind;
  item?: PurchasingRecord;
  canEdit: boolean;
  sourceKind?: PurchasingRecordKind;
  sources: PurchasingRecord[];
  onClose: () => void;
  onSaved: (item: PurchasingRecord) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || saving.current) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const optional = (name: string) => read(name) || null;
    const amount = read("amount");
    const input: PurchasingRecordInput = {
      kind, subject: read("subject"), status: read("status"), supplier: optional("supplier"), sourceId: optional("sourceId"),
      reference: optional("reference"), dueOn: optional("dueOn"), amountCents: amount ? Math.round(Number(amount) * 100) : null,
      notes: optional("notes"),
    };
    setError("");
    saving.current = true;
    setBusy(true);
    try { onSaved(await savePurchasingRecord(input, item?.id)); }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  return <Modal open size="lg" title={item ? recordNumber(kind, item.number) : `New ${singular[kind]}`}
    onClose={() => { if (!saving.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={busy || !canEdit} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Subject
          <input name="subject" className="input" maxLength={200} required defaultValue={item?.subject} />
        </label>
        {kind !== "requests" && <label className="grid gap-1 text-xs font-semibold">Supplier
          <input name="supplier" className="input" maxLength={160} required={kind === "supplier-quotations"} defaultValue={item?.supplier ?? ""} />
        </label>}
        {sourceKind && <label className="grid gap-1 text-xs font-semibold">{sourceKind === "requests" ? "Linked purchase request" : "Linked RFQ"}
          <select name="sourceId" className="select" defaultValue={item?.sourceId ?? ""}>
            <option value="">None</option>
            {sources.map((source) => <option key={source.id} value={source.id}>{recordNumber(sourceKind, source.number)} | {source.subject}</option>)}
          </select>
        </label>}
        <label className="grid gap-1 text-xs font-semibold">Reference
          <input name="reference" className="input" maxLength={160} defaultValue={item?.reference ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">{kind === "supplier-quotations" ? "Valid until" : "Due date"}
          <input name="dueOn" className="input" type="date" defaultValue={item?.dueOn ?? ""} />
        </label>
        {kind === "supplier-quotations" && <label className="grid gap-1 text-xs font-semibold">Quoted amount (INR)
          <input name="amount" className="input" type="number" min="0" max="21474836.47" step="0.01"
            defaultValue={item?.amountCents == null ? "" : item.amountCents / 100} />
        </label>}
        <label className="grid gap-1 text-xs font-semibold">Status
          <select name="status" className="select" defaultValue={item?.status ?? purchasingStatuses[kind][0]}>
            {purchasingStatuses[kind].map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Notes
          <textarea name="notes" className="input" rows={4} maxLength={4000} defaultValue={item?.notes ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{canEdit ? "Cancel" : "Close"}</button>
        {canEdit && <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save record"}</button>}
      </div>
    </form>
  </Modal>;
}
