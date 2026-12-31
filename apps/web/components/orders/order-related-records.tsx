"use client";

import { hasAdminAccess } from "@herbal/types";
import { RecordList } from "@/components/ui/record-list";
import { OrderSummary } from "./order-summary";
import type { Order, SupportCase, SavedInvoice } from "@herbal/types";
import { ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { caseNumber, statusLabels } from "@/components/support/support-ui";
import { useCrm } from "@/lib/crm-store";
import {
  listSupportCases, listInvoices, getSubscription, saveSubscription, cancelSubscription, type BillingSchedule,
} from "@/lib/api";

const action = "inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline";
const add = <><Plus size={16} /> Add</>;

function Card({ title, count, control, children }: {
  title: string; count?: number; control?: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" aria-expanded={open} className="flex items-center gap-2 font-semibold" onClick={() => setOpen(!open)}>
        <ChevronDown size={16} className={open ? "" : "-rotate-90"} />{title} ({count ?? "..."})
      </button>
      {control}
    </div>
    {open && <div className="mt-5 grid gap-3 text-sm leading-relaxed">{children}</div>}
  </section>;
}

export function OrderRelatedRecords({ order }: { order: Order }) {
  const { user } = useCrm();
  const admin = hasAdminAccess(user?.role);
  const [tickets, setTickets] = useState<SupportCase[] | null>();
  const [invoices, setInvoices] = useState<SavedInvoice[] | null>();
  const [schedule, setSchedule] = useState<BillingSchedule | null>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const eligible = order.status === "delivered" && order.paymentStatus === "paid";
  const query = "orderId=" + encodeURIComponent(order.id);
  const invoiceUrl = "/finance/invoices/new?" + query;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    listSupportCases(signal).then(rows => {
      if (!signal.aborted) setTickets(rows.filter(row => row.orderId === order.id));
    }).catch(() => { if (!signal.aborted) setTickets(null); });
    listInvoices(signal).then(rows => {
      if (!signal.aborted) setInvoices(rows.filter(row => row.orderId === order.id));
    }).catch(() => { if (!signal.aborted) setInvoices(null); });
    getSubscription(order.id, signal).then(data => {
      if (!signal.aborted) setSchedule(data.schedule);
    }).catch(() => { if (!signal.aborted) setError("Could not load subscription."); });
    return () => controller.abort();
  }, [order.id]);

  async function update(data: BillingSchedule | null) {
    if (busy || (!data && !window.confirm("Cancel this billing schedule?"))) return;
    setBusy(true);
    setError("");
    try {
      if (data) setSchedule(await saveSubscription(order.id, data));
      else {
        await cancelSubscription(order.id);
        setSchedule(null);
      }
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update subscription.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <OrderSummary order={order} />
    <Card title="Tickets" count={tickets?.length} control={eligible ?
      <Link className={action} href={"/support/cases?new=1&" + query}>{add}</Link> :
      <button type="button" disabled className={action + " opacity-40"}>{add}</button>}>
      {tickets === null ? "Could not load tickets." : tickets?.length === 0 ? "Track customer requests for this order." :
        tickets && <RecordList label="tickets" className="space-y-3">{tickets.map(row => <li key={row.id}><Link className="hover:underline" href={"/support/cases/" + row.id}>
          <strong>{caseNumber(row.number)}</strong> &middot; {row.subject} &middot; {statusLabels[row.status]}
        </Link></li>)}</RecordList>}
      {!eligible && <p className="text-xs text-slate-500">Tickets are available after payment and delivery.</p>}
    </Card>
    <Card title="Invoices" count={invoices?.length} control={<Link className={action} href={invoiceUrl}>{add}</Link>}>
      {invoices === null ? "Could not load invoices." : invoices?.length === 0 ? "Create an invoice for this order and track the customer's payment." :
        invoices && <RecordList label="invoices" className="space-y-3">{invoices.map(row => <li key={row.id}><Link className="hover:underline" href={"/finance/invoices/saved?invoiceId=" + encodeURIComponent(row.id)}>
          <strong>{row.number}</strong> &middot; {row.subject} &middot; {row.status}
        </Link></li>)}</RecordList>}
      <Link className="justify-self-center rounded-full border border-line px-4 py-2 font-medium hover:bg-slate-50"
        href={"/finance/order-payments?search=" + encodeURIComponent(order.number)}>View payment</Link>
    </Card>
    <Card title="Subscriptions" count={schedule === undefined ? undefined : schedule ? 1 : 0}
      control={admin && schedule !== undefined && !editing &&
        <button className={action} type="button" onClick={() => setEditing(true)}>{schedule ? "Edit" : add}</button>}>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {editing ? <form className="grid gap-3" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        void update({ interval: String(fields.get("interval")), nextBillingOn: String(fields.get("date")) });
      }}>
        <label>Billing frequency<select className="select mt-1" name="interval" defaultValue={schedule?.interval}>
          <option>Monthly</option><option>Quarterly</option><option>Yearly</option>
        </select></label>
        <label>Next billing date<input type="date" required className="input mt-1" name="date" defaultValue={schedule?.nextBillingOn} /></label>
        <p>Invoices and date changes are manual. Customers are never charged automatically.</p>
        <div className="flex gap-3">
          <button disabled={busy} className="btn-secondary" type="submit">Save</button>
          <button disabled={busy} type="button" onClick={() => { setEditing(false); setError(""); }}>Back</button>
        </div>
      </form> : schedule ? <>
        <p>{schedule.interval} &middot; Next billing date {schedule.nextBillingOn}</p>
        <p>Create each invoice and update the next date manually.</p>
        <Link className={action} href={invoiceUrl}>Create invoice</Link>
        {admin && <button type="button" disabled={busy} className="justify-self-start text-red-700" onClick={() => update(null)}>Cancel subscription</button>}
      </> : schedule === null && <>
        <p>Keep track of recurring billing dates for this order. Invoicing is manual.</p>
        {admin && <button type="button" className="justify-self-center rounded-full border border-line px-4 py-2 font-medium hover:bg-slate-50" onClick={() => setEditing(true)}>Set up schedule</button>}
      </>}
    </Card>
  </>;
}
