"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import { supportChannels, supportPriorities, supportStatuses, type BusinessAccount, type SupportCase, type SupportCaseInput } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { createSupportCase, listBusinessAccounts, listSupportCases } from "@/lib/api";
import { caseNumber, errorText, initials, priorityLabels, responseSla, statusLabels, SupportChip } from "./support-ui";

export function SupportCases() {
  const router = useRouter();
  const params = useSearchParams();
  const creating = params.get("new") === "1";
  const [cases, setCases] = useState<SupportCase[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [channel, setChannel] = useState("");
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
    (!priority || item.priority === priority) && (!channel || item.channel === channel) &&
    [caseNumber(item.number), item.subject, item.customer].some((value) => value.toLowerCase().includes(term)));
  const pagination = usePagination(filtered, JSON.stringify([term, status, priority, channel]));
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
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={query} onSearch={setQuery} label="Search tickets" placeholder="Search ticket number, subject or customer">
          <select aria-label="Case priority" className="select w-auto py-2 text-[11.5px]" value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="">All priorities</option>
            {supportPriorities.map((value) => <option key={value} value={value}>{priorityLabels[value]}</option>)}
          </select>
          <select aria-label="Support channel" className="select w-auto py-2 text-[11.5px]" value={channel} onChange={(event) => setChannel(event.target.value)}>
            <option value="">All channels</option>
            {supportChannels.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          {(query || status || priority || channel) && <button type="button" className="btn-ghost text-xs" onClick={() => {
            setQuery(""); setStatus(""); setPriority(""); setChannel("");
          }}>Clear filters</button>}
        </SearchFilters>
        <Tabs items={[
          { id: "", label: "All", count: cases?.length },
          ...supportStatuses.map((id) => ({
            id, label: statusLabels[id], count: cases?.filter((item) => item.status === id).length,
          })),
        ]} value={status} onChange={setStatus} layoutId="case-status-tabs" />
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
      </> : <div className="p-4"><EmptyState title={cases.length ? "No matching tickets" : "No tickets yet"} /></div>}
      {cases && !error && <Pagination label="Case pages" {...pagination} />}
    </section>
    {(creating || adding) && <NewTicket companyId={creating ? params.get("companyId") : null} customer={creating ? params.get("customer") ?? "" : ""}
      onClose={() => creating ? router.replace("/support/cases") : setAdding(false)}
      onCreated={(id) => {
        const href = `/support/cases/${id}`;
        if (creating) router.replace(href);
        else router.push(href);
      }} />}
  </div>;
}

function NewTicket({ companyId, customer, onClose, onCreated }: { companyId: string | null; customer: string; onClose: () => void; onCreated: (id: string) => void }) {
  const [companies, setCompanies] = useState<BusinessAccount[] | null>();
  const [choice, setChoice] = useState<string>();
  useEffect(() => {
    let active = true;
    listBusinessAccounts().then(
      ({ data }) => { if (active) setCompanies(data); },
      () => { if (active) setCompanies(null); },
    );
    return () => { active = false; };
  }, []);
  const initial = companies?.find((item) => companyId ? item.id === companyId : item.name === customer);
  const selected = choice ?? initial?.id ?? (companies === null || companies?.length === 0 || customer ? "manual" : "");
  const company = companies?.find((item) => item.id === selected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const input: SupportCaseInput = {
      subject: value("subject"), customer: company?.name ?? value("customer"), contact: value("contact"), category: value("category"),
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
        <label className="space-y-1 text-xs font-semibold">Company name
          <select className="select" name="companyId" required value={selected} onChange={(event) => setChoice(event.target.value)}>
            <option value="" disabled>{companies === undefined ? "Loading companies..." : "Select company"}</option>
            {companies?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value="manual">Enter customer manually</option>
          </select>
        </label>
        {selected === "manual" && <label className="space-y-1 text-xs font-semibold">Customer
          <input className="input" name="customer" defaultValue={customer} required maxLength={160} />
        </label>}
        {companies === null && <p role="alert" className="text-xs text-clay">Could not load companies. Enter the customer name manually.</p>}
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
