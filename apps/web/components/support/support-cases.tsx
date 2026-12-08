"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Search } from "lucide-react";
import { supportChannels, supportPriorities, supportStatuses, type SupportCase, type SupportCaseInput } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { createSupportCase, listSupportCases } from "@/lib/api";
import { caseNumber, errorText, initials, priorityLabels, responseSla, statusLabels, SupportChip } from "./support-ui";

export function SupportCases() {
  const router = useRouter();
  const [cases, setCases] = useState<SupportCase[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listSupportCases(controller.signal).then(
      (records) => { if (!controller.signal.aborted) { setCases(records); setNow(Date.now()); } },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [attempt]);

  const term = query.trim().toLowerCase();
  const filtered = (cases ?? []).filter((item) => (!status || item.status === status) &&
    [caseNumber(item.number), item.subject, item.customer].some((value) => value.toLowerCase().includes(term)));
  const pagination = usePagination(filtered, `${term}:${status}`);
  const responses = (cases ?? []).flatMap((item) => item.firstResponseAt ? [Date.parse(item.firstResponseAt) - Date.parse(item.createdAt)] : []);
  const ratings = (cases ?? []).flatMap((item) => item.satisfaction === null ? [] : [item.satisfaction]);
  const metrics = [
    { label: "Open", value: cases?.filter((item) => item.status === "open").length },
    { label: "Pending", value: cases?.filter((item) => item.status === "pending").length },
    { label: "Avg. first response", value: responses.length ? `${Math.round(responses.reduce((sum, value) => sum + value, 0) / responses.length / 60000)} min` : undefined },
    { label: "Customer satisfaction", value: ratings.length ? `${(ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(1)}/5` : undefined },
  ];

  return <div className="space-y-6">
    <PageHeader eyebrow="Support" title="Cases" description="Track customer support tickets and follow up on responses."
      titleBadge={cases && <span className="ml-3 inline-block rounded-full bg-mint px-2.5 py-1 align-middle text-xs font-semibold text-forest">{cases.length}</span>}
      actions={<button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus className="size-4" /> New ticket</button>} />
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(({ label, value }) => <div className="card p-4 sm:p-5" key={label}>
        <dt className="text-xs font-semibold text-muted">{label}</dt>
        <dd className="mt-2 text-2xl font-bold tabular text-ink sm:text-3xl">{value ?? "-"}</dd>
      </div>)}
    </dl>
    <section className="card overflow-hidden" aria-label="Support tickets">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <label className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input aria-label="Search tickets" className="input pl-9" placeholder="Search tickets" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label="Filter by status" className="select w-auto" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {supportStatuses.map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}
        </select>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !cases ? <p className="p-4 text-sm text-muted" role="status">Loading tickets...</p> : filtered.length ? <>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[780px]">
            <thead><tr>{["Ticket", "Subject", "Customer", "Priority", "Status", "Assigned", "Response SLA", ""].map((label) =>
              <th key={label} scope="col">{label || <span className="sr-only">Details</span>}</th>)}</tr></thead>
            <tbody>{pagination.items.map((item) => {
              const href = `/support/cases/${item.id}`;
              const sla = responseSla(item, now);
              return <tr key={item.id} className="hover:bg-paper">
                <td className="whitespace-nowrap font-semibold">{caseNumber(item.number)}</td>
                <td><Link className="font-semibold text-forest hover:underline" href={href}>{item.subject}</Link></td>
                <td>{item.customer}</td>
                <td><SupportChip value={item.priority} /></td>
                <td><SupportChip value={item.status} /></td>
                <td>{item.assigneeName ? <span title={item.assigneeName}><Avatar size="sm" name={item.assigneeName} initials={initials(item.assigneeName)} /></span> : <span className="text-muted">Unassigned</span>}</td>
                <td className={`whitespace-nowrap font-medium ${sla.tone}`}>{sla.label}</td>
                <td><Link href={href} className="icon-btn" aria-label={`View ticket ${caseNumber(item.number)}`}><ArrowRight className="size-4" /></Link></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <Pagination label="Case pages" {...pagination} />
      </> : <div className="p-4"><EmptyState title={cases.length ? "No matching tickets" : "No tickets yet"} /></div>}
    </section>
    {adding && <NewTicket onClose={() => setAdding(false)} onCreated={(id) => router.push(`/support/cases/${id}`)} />}
  </div>;
}

function NewTicket({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const input: SupportCaseInput = {
      subject: value("subject"), customer: value("customer"), contact: value("contact"), category: value("category"),
      channel: value("channel") as SupportCaseInput["channel"], priority: value("priority") as SupportCaseInput["priority"],
      body: value("body"),
    };
    setBusy(true);
    setError("");
    try { onCreated((await createSupportCase(input)).id); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return <Modal open title="New ticket" onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold sm:col-span-2">Subject<input className="input" name="subject" required maxLength={200} /></label>
        <label className="space-y-1 text-xs font-semibold">Customer<input className="input" name="customer" required maxLength={160} /></label>
        <label className="space-y-1 text-xs font-semibold">Contact<input className="input" name="contact" required maxLength={160} /></label>
        <label className="space-y-1 text-xs font-semibold">Priority<select className="select" name="priority" defaultValue="medium">
          {supportPriorities.map((value) => <option key={value} value={value}>{priorityLabels[value]}</option>)}
        </select></label>
        <label className="space-y-1 text-xs font-semibold">Channel<select className="select" name="channel">
          {supportChannels.map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label className="space-y-1 text-xs font-semibold sm:col-span-2">Category<input className="input" name="category" required maxLength={100} /></label>
        <label className="space-y-1 text-xs font-semibold sm:col-span-2">Customer message<textarea className="input" name="body" rows={4} required maxLength={10000} /></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Creating..." : "Create ticket"}</button></div>
    </form>
  </Modal>;
}
