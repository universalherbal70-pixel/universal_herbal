"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Download, Plus } from "lucide-react";
import type { FinanceDocument, FinanceOrder, FinanceOverview } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { createFinanceDraft, finalizeFinanceDocument, loadFinance, recordFinanceCredit, recordFinancePayment, recordFinanceReceipt, updateFinanceDraft } from "@/lib/api";
import { downloadCsv } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = (cents: number) => inr.format(cents / 100);
const uncredited = (doc: FinanceDocument) => doc.totalCents - (doc.creditedCents ?? 0);
const balance = (doc: FinanceDocument) => Math.max(0, uncredited(doc) - doc.paidCents);
const creditBalance = (doc: FinanceDocument) => Math.max(0, doc.paidCents - uncredited(doc));
const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";
const stateOf = (doc: FinanceDocument) => doc.status === "draft" ? "Draft" : creditBalance(doc) > 0 ? "Credit balance" : !balance(doc) ? (doc.creditedCents ? "Settled" : "Paid") : doc.paidCents ? "Partially paid" : "Outstanding";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

type Dialog =
  | { type: "draft"; doc?: FinanceDocument }
  | { type: "payment" | "finalize" | "details" | "credit"; doc: FinanceDocument }
  | { type: "receipt" };

export function FinanceWorkspace({ section, title, canManage }: { section: string; title: string; canManage: boolean }) {
  const [result, setResult] = useState<FinanceOverview>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog>();
  const { toast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    loadFinance(controller.signal).then(
      (data) => { if (!controller.signal.aborted) { setResult(data); setError(""); } },
      (cause) => { if (!controller.signal.aborted) setError(errorMessage(cause)); },
    );
    return () => controller.abort();
  }, [version]);

  const orders = result?.purchaseOrders ?? [];
  const docs = result?.documents.filter((item) => item.kind === "bill") ?? [];
  const available = orders.filter((order) => !docs.some((doc) => doc.purchaseOrderId === order.id)
    && order.items.some((item) => (item.receivedQuantity ?? 0) > 0));
  const receiptOrders = section === "bills" ? orders.filter((order) =>
    !docs.some((doc) => doc.purchaseOrderId === order.id && doc.status === "open")) : [];
  const outstanding = result?.documents.filter((doc) => doc.status === "open" && balance(doc) > 0) ?? [];
  const creditable = result?.documents.filter((doc) => doc.status === "open" && uncredited(doc) > 0) ?? [];
  const paymentKind = section === "payments-made" ? "bill" : "invoice";
  const payable = outstanding.filter((doc) => doc.kind === paymentKind);
  const [paymentTarget, setPaymentTarget] = useState("");
  const paymentDoc = (section === "credit-notes" ? creditable : payable).find((doc) => doc.id === paymentTarget);

  function complete(description: string) {
    setDialog(undefined);
    setVersion((value) => value + 1);
    toast({ title: description });
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Finance" title={title}
      actions={canManage && section === "bills" && <>
        <button type="button" className="btn-secondary" disabled={!receiptOrders.length}
          onClick={() => setDialog({ type: "receipt" })}>Record received quantities</button>
        <button type="button" className="btn-primary" disabled={!available.length}
          onClick={() => setDialog({ type: "draft" })}>
          <Plus className="size-4" /> Create bill
        </button>
      </>} />
    {error && <div className="card flex flex-wrap items-center gap-3 p-4">
      <p role="alert" className="text-sm text-rose">{error}</p>
      <button type="button" className="btn-secondary" onClick={() => { setError(""); setVersion((value) => value + 1); }}>Retry</button>
    </div>}
    {!result && !error && <p role="status" className="text-sm text-muted">Loading finance records…</p>}
    {result && section === "bills" && <FinanceTable title={title}
      headers={["Number", "Order", "Billing party", "Due date", "Status", "Total", "Outstanding", ...(canManage ? ["Actions"] : [])]}
      rows={docs.map((doc) => ({ id: doc.id, cells: [
        <button key="number" type="button" className="font-bold text-forest hover:underline" onClick={() => setDialog({ type: "details", doc })}>{doc.number}</button>,
        doc.sourceNumber, doc.party, doc.dueOn, stateOf(doc), money(doc.totalCents), money(balance(doc)),
        ...(canManage ? [<div key="actions" className="flex flex-wrap gap-2">
          {doc.status === "draft" ? <>
            <button type="button" className="btn-secondary" onClick={() => setDialog({ type: "draft", doc })}>Edit draft</button>
            <button type="button" className="btn-secondary" onClick={() => setDialog({ type: "finalize", doc })}>Verify bill</button>
          </> : balance(doc) > 0 && <button type="button" className="btn-secondary" onClick={() => setDialog({ type: "payment", doc })}>Record payment</button>}
        </div>] : []),
      ] }))} />}
    {result && (section === "payments-received" || section === "payments-made" || section === "credit-notes") && <>
      {canManage && <div className="card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-48 flex-1 text-xs font-semibold">
          {section === "credit-notes" ? "Invoice or bill" : paymentKind === "invoice" ? "Customer invoice" : "Supplier bill"}
          <select value={paymentTarget} className="select mt-1" onChange={(event) => setPaymentTarget(event.target.value)}>
            <option value="">{section === "credit-notes" ? "Select a finalized document" : "Select an outstanding document"}</option>
            {(section === "credit-notes" ? creditable : payable).map((doc) => <option key={doc.id} value={doc.id}>{doc.number} · {doc.party} · {money(section === "credit-notes" ? uncredited(doc) : balance(doc))}</option>)}
          </select>
        </label>
        <button type="button" className="btn-primary" disabled={!paymentDoc}
          onClick={() => paymentDoc && setDialog({ type: section === "credit-notes" ? "credit" : "payment", doc: paymentDoc })}>
          {section === "credit-notes" ? "Issue credit note" : "Record payment"}
        </button>
      </div>}
      {section === "credit-notes" ? <FinanceTable title="Credit notes"
        headers={["Credit note", "Document", "Billing party", "Amount", "GST", "Reason", "Recorded by"]}
        rows={(result.creditNotes ?? []).map((note) => ({ id: note.id, cells: [
          note.number, note.document.number, note.document.party, money(note.amountCents),
          money(note.gstCents ?? 0), note.reason, note.actorName,
        ] }))} /> : <PaymentHistory
        history={result.payments.filter((payment) => payment.document.kind === paymentKind)}
        documents={result.documents}
        onOpenDocument={(doc) => setDialog({ type: "details", doc })}
      />}
    </>}
    {result && section === "reports" && <FinanceReports data={result} />}
    {result && section === "contacts" && <>
      <FinanceTable title="Customer billing details" headers={["Customer", "Company", "Email", "Phone", "Billing address"]}
        rows={result.customers.map((customer) => ({ id: customer.id, cells: [
          customer.name, customer.company || "—", customer.email, customer.phone,
          [customer.line1, customer.city, customer.state, customer.postalCode, customer.country].filter(Boolean).join(", "),
        ] }))} />
      <FinanceTable title="Supplier billing details" headers={["Supplier", "Contact", "Email", "Phone", "Billing address"]}
        rows={result.suppliers.map((supplier) => ({ id: supplier.id, cells: [supplier.name, supplier.contactName, supplier.email, supplier.phone, supplier.address] }))} />
    </>}
    {dialog && <FinanceDialog dialog={dialog} orders={available} receiptOrders={receiptOrders} onClose={() => setDialog(undefined)} onComplete={complete} />}
  </div>;
}

function FinanceTable({ title, headers, rows, actions }: {
  title: string; headers: string[]; rows: { id: string; cells: ReactNode[] }[]; actions?: ReactNode;
}) {
  const pagination = usePagination(rows, title);
  return <>
    <section className="card overflow-hidden" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <h2 className="section-title">{title}</h2>{actions}
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={headers[index]}>{cell || "—"}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <div className="p-4 pt-0"><EmptyState title="No records to show" /></div>}
    </section>
    {pagination.total > 0 && <Pagination label={`${title} pages`} {...pagination}
      summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} records`} />}
  </>;
}

function PaymentHistory({ history, exportable, documents, onOpenDocument }: {
  history: FinanceOverview["payments"];
  exportable?: boolean;
  documents?: FinanceDocument[];
  onOpenDocument?: (doc: FinanceDocument) => void;
}) {
  const headers = ["Document", "Type", "Billing party", "Date", "Method", "Reference", "Amount", "Recorded by"];
  const values = history.map((payment) => ({
    id: payment.id, cells: [payment.document.number, payment.document.kind === "invoice" ? "Customer payment" : "Supplier payment",
      payment.document.party, payment.paidOn, payment.method, payment.reference, (payment.amountCents / 100).toFixed(2), payment.actorName],
  }));
  const documentsByNumber = new Map(documents?.map((doc) => [doc.number, doc]));
  const rows = values.map((row) => {
    const doc = documentsByNumber.get(row.cells[0]);
    if (!doc || !onOpenDocument) return row;
    return { ...row, cells: [
      <button key={doc.id} type="button" className="font-bold text-forest hover:underline"
        onClick={() => onOpenDocument(doc)}>{doc.number}</button>,
      ...row.cells.slice(1),
    ] };
  });
  return <FinanceTable title="Payment history" headers={headers} rows={rows}
    actions={exportable && <ExportButton name="finance-payment-history" headers={headers} values={values.map((row) => row.cells)} />} />;
}

function ExportButton({ name, headers, values }: { name: string; headers: string[]; values: string[][] }) {
  return <button type="button" className="btn-secondary" disabled={!values.length}
    onClick={() => downloadCsv(`${name}.csv`, headers, values.map((row) => row.map((value) => /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value)))}>
    <Download className="size-3.5" /> Export CSV
  </button>;
}

function GstReport({ documents }: { documents: FinanceDocument[] }) {
  const headers = ["Document", "Type", "Billing party", "GST", "GST credited", "Net GST"];
  const rows = documents.filter((doc) => doc.status === "open" && doc.gstCents > 0).map((doc) => ({
    id: doc.id,
    cells: [doc.number, doc.kind === "invoice" ? "Customer invoice" : "Supplier bill", doc.party,
      (doc.gstCents / 100).toFixed(2), (doc.creditedGstCents / 100).toFixed(2),
      ((doc.gstCents - doc.creditedGstCents) / 100).toFixed(2)],
  }));
  if (!rows.length) return null;
  return <FinanceTable title="GST register" headers={headers} rows={rows}
    actions={<ExportButton name="finance-gst-register" headers={headers} values={rows.map((row) => row.cells)} />} />;
}

function FinanceReports({ data }: { data: FinanceOverview }) {
  const headers = ["Document", "Order", "Billing party", "Due date", "Status", "Total", "Paid", "Credits", "Outstanding"];
  return <>
    {(["invoice", "bill"] as const).map((kind) => {
      const title = kind === "invoice" ? "Outstanding customer invoices" : "Unpaid supplier bills";
      const rows = data.documents.filter((doc) => doc.kind === kind && doc.status === "open" && balance(doc) > 0)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .map((doc) => ({ id: doc.id, cells: [doc.number, doc.sourceNumber, doc.party, doc.dueOn, stateOf(doc),
          (doc.totalCents / 100).toFixed(2), (doc.paidCents / 100).toFixed(2), ((doc.creditedCents ?? 0) / 100).toFixed(2), (balance(doc) / 100).toFixed(2)] }));
      return <FinanceTable key={kind} title={title} headers={headers} rows={rows}
        actions={<ExportButton name={`finance-${kind}s`} headers={headers} values={rows.map((row) => row.cells)} />} />;
    })}
    <FinanceTable title="Credit balances" headers={["Document", "Billing party", "Credit balance"]}
      rows={data.documents.filter((doc) => creditBalance(doc) > 0).map((doc) => ({
        id: doc.id, cells: [doc.number, doc.party, money(creditBalance(doc))],
      }))} />
    <PaymentHistory history={data.payments} exportable />
    <GstReport documents={data.documents} />
    <FinanceTable title="Recent audit activity" headers={["Document", "Change", "User", "Timestamp"]}
      rows={data.audit.map((event) => ({ id: event.id, cells: [
        data.documents.find((doc) => doc.id === event.documentId)?.number, event.action, event.actorName,
        new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(event.createdAt)),
      ] }))} />
  </>;
}

function receivedTotal(order: FinanceOrder) {
  return order.items.reduce((total, item) => total + (item.receivedQuantity ?? 0) * item.price, 0);
}

function FinanceDialog({ dialog, orders, receiptOrders, onClose, onComplete }: {
  dialog: Dialog; orders: FinanceOrder[]; receiptOrders: FinanceOrder[]; onClose: () => void; onComplete: (message: string) => void;
}) {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [orderId, setOrderId] = useState("");
  const [draftAmount, setDraftAmount] = useState(dialog.type === "draft" && dialog.doc ? String(dialog.doc.totalCents / 100) : "");
  const doc = "doc" in dialog ? dialog.doc : undefined;
  const receiptOrder = receiptOrders.find((order) => order.id === orderId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const value = (field: string) => String(form.get(field) ?? "").trim();
    try {
      if (dialog.type === "receipt") {
        if (!receiptOrder) throw new Error("Select a purchase order.");
        await recordFinanceReceipt(receiptOrder.id, receiptOrder.items.map((item) => ({
          itemId: item.id!, quantity: Number(value(`received-${item.id}`)),
        })));
        onComplete("Received quantities saved");
      } else if (dialog.type === "credit") {
        await recordFinanceCredit(dialog.doc.id, {
          amountCents: Math.round(Number(value("amount")) * 100),
          gstCents: Math.round(Number(value("gst")) * 100),
          reason: value("reason"),
        });
        onComplete("Credit note issued");
      } else if (dialog.type === "draft") {
        const input = { gstCents: Math.round(Number(value("gst")) * 100), dueOn: value("dueOn"), reference: value("reference"), notes: value("notes"),
          totalCents: Math.round(Number(draftAmount) * 100) };
        if (dialog.doc) await updateFinanceDraft(dialog.doc.id, input);
        else await createFinanceDraft({ ...input, kind: "bill", orderId });
        onComplete("Draft saved");
      } else if (dialog.type === "finalize") {
        await finalizeFinanceDocument(dialog.doc.id);
        onComplete(dialog.doc.kind === "invoice" ? "Invoice issued" : "Bill verified");
      } else if (dialog.type === "payment") {
        await recordFinancePayment(dialog.doc.id, { amountCents: Math.round(Number(value("amount")) * 100), paidOn: value("paidOn"),
          method: value("method"), reference: value("reference") });
        onComplete("Payment recorded");
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  if (dialog.type === "details") return <Modal open title={dialog.doc.number} description={dialog.doc.party} onClose={onClose}>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {[
        ["Source order", dialog.doc.sourceNumber], ["Due date", dialog.doc.dueOn], ["Status", stateOf(dialog.doc)],
        ["Total", money(dialog.doc.totalCents)], ["Paid", money(dialog.doc.paidCents)], ["Credits", money(dialog.doc.creditedCents ?? 0)], ["Included GST", money(dialog.doc.gstCents ?? 0)], ["Outstanding", money(balance(dialog.doc))], ["Credit balance", money(creditBalance(dialog.doc))],
        ["Reference", dialog.doc.reference || "—"], ["Notes", dialog.doc.notes || "—"],
      ].map(([label, value]) => <div key={label}><dt className="font-semibold text-muted">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>)}
    </dl>
    {dialog.doc.sourceDetails?.billing && <p className="mt-4 text-sm text-muted">
      {[dialog.doc.sourceDetails.billing.line1, dialog.doc.sourceDetails.billing.city, dialog.doc.sourceDetails.billing.state,
        dialog.doc.sourceDetails.billing.postalCode, dialog.doc.sourceDetails.billing.country].filter(Boolean).join(", ")}
    </p>}
    {dialog.doc.sourceDetails && <div className="mt-4">
      <FinanceTable title="Document items" headers={["Product", "SKU", "Quantity", "Unit price"]}
        rows={dialog.doc.sourceDetails.items.map((item, index) => ({ id: String(index), cells: [item.name, item.sku, String(item.quantity), money(item.price * 100)] }))} />
    </div>}
  </Modal>;

  const title = dialog.type === "draft" ? `${doc ? "Edit" : "Create"} supplier bill draft`
    : dialog.type === "payment" ? "Record completed payment"
      : dialog.type === "credit" ? "Issue credit note"
        : dialog.type === "receipt" ? "Record received quantities"
          : doc?.kind === "invoice" ? "Issue invoice" : "Verify supplier bill";
  return <Modal open title={title} description={doc?.number} onClose={() => { if (!active.current) onClose(); }}>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-3">
        {dialog.type === "receipt" && <>
          <label className="block text-xs font-semibold">Purchase order
            <select className="select mt-1" required value={orderId} onChange={(event) => setOrderId(event.target.value)}>
              <option value="">Select an approved order</option>
              {receiptOrders.map((order) => <option key={order.id} value={order.id}>{order.number} | {order.party}</option>)}
            </select>
          </label>
          {receiptOrder && <p className="text-sm text-muted">Enter the total quantity received to date.</p>}
          {receiptOrder?.items.map((item) => <label key={item.id} className="block text-xs font-semibold">
            {item.name} ({item.sku}), ordered {item.quantity}
            <input className="input mt-1" type="number" name={`received-${item.id}`}
              defaultValue={item.receivedQuantity ?? 0} min={0} max={item.quantity} step={1} required />
          </label>)}
        </>}
        {dialog.type === "credit" && <>
          <p className="text-sm text-muted">Available to credit {money(uncredited(dialog.doc))}</p>
          <label className="block text-xs font-semibold">Credit amount (INR)
            <input className="input mt-1" name="amount" type="number" min="0.01" max={uncredited(dialog.doc) / 100} step="0.01" required />
          </label>
          <label className="block text-xs font-semibold">Included GST adjustment (INR)
            <input className="input mt-1" name="gst" type="number" min="0"
              max={((dialog.doc.gstCents ?? 0) - (dialog.doc.creditedGstCents ?? 0)) / 100} step="0.01" defaultValue="0" />
          </label>
          <label className="block text-xs font-semibold">Reason
            <textarea className="input mt-1" name="reason" maxLength={4000} required />
          </label>
        </>}
        {dialog.type === "draft" && <>
          {!doc && <label className="block text-xs font-semibold">Source order
            <select className="select mt-1" required value={orderId} onChange={(event) => {
              setOrderId(event.target.value);
              const order = orders.find((item) => item.id === event.target.value);
              setDraftAmount(order ? String(receivedTotal(order)) : "");
            }}>
              <option value="">Select order</option>
              {orders.map((order) => <option key={order.id} value={order.id}>{order.number} · {order.party} · {money(order.total * 100)}</option>)}
            </select>
          </label>}
          <label className="block text-xs font-semibold">Due date
            <input className="input mt-1" type="date" name="dueOn" defaultValue={doc?.dueOn} required />
          </label>
          <label className="block text-xs font-semibold">Supplier bill total (₹)
            <input className="input mt-1" type="number" min="0.01" max="21474836.47" step="0.01" required value={draftAmount}
              onChange={(event) => setDraftAmount(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold">GST included in the total (INR, if applicable)
            <input className="input mt-1" name="gst" type="number" min="0" step="0.01" defaultValue={(doc?.gstCents ?? 0) / 100} />
          </label>
          <label className="block text-xs font-semibold">Supplier bill reference
            <input className="input mt-1" name="reference" defaultValue={doc?.reference ?? ""} maxLength={200} />
          </label>
          <label className="block text-xs font-semibold">Notes
            <textarea className="input mt-1" name="notes" defaultValue={doc?.notes ?? ""} rows={3} maxLength={4000} />
          </label>
        </>}
        {dialog.type === "payment" && <>
          <p className="text-sm text-muted">Outstanding {money(balance(dialog.doc))}</p>
          <label className="block text-xs font-semibold">Amount paid (₹)
            <input className="input mt-1" type="number" name="amount" min="0.01" max={balance(dialog.doc) / 100} step="0.01" required />
          </label>
          <label className="block text-xs font-semibold">Payment date
            <input className="input mt-1" type="date" name="paidOn" max={today()} defaultValue={today()} required />
          </label>
          <label className="block text-xs font-semibold">Method
            <select className="select mt-1" name="method" required defaultValue="">
              <option value="" disabled>Select a method</option>
              <option value="bank-transfer">Bank transfer</option><option value="upi">UPI</option><option value="card">Card</option>
              <option value="cash">Cash</option><option value="cheque">Cheque</option><option value="other">Other</option>
            </select>
          </label>
          <label className="block text-xs font-semibold">Payment reference
            <input className="input mt-1" name="reference" maxLength={150} required />
          </label>
        </>}
        {dialog.type === "finalize" && <p className="text-sm">Confirm {dialog.doc.number} against {dialog.doc.sourceNumber} for {money(dialog.doc.totalCents)}.</p>}
        {error && <p role="alert" className="text-sm text-rose">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" className="btn-primary">{busy ? "Saving…" : dialog.type === "payment" ? "Record payment" : dialog.type === "receipt" ? "Save quantities" : dialog.type === "draft" ? "Save draft" : title}</button>
        </div>
      </fieldset>
    </form>
  </Modal>;
}
