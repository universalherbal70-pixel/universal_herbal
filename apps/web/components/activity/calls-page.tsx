"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CirclePlay, Clock3, Pencil, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing } from "lucide-react";
import type { CallOutcome, SalesActivityEntry } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { listCalls } from "@/lib/api";
import { callDuration, callOutcome, callOutcomeLabels, summarizeCalls } from "@/lib/calls";
import { useCrm } from "@/lib/crm-store";
import { documentRecordHref } from "@/lib/documents";
import { activityTimestamp } from "@/lib/sales-activity";
import { formatOptionalDateTime, timeAgoWithReference } from "@/lib/utils";
import { CallForm } from "./call-form";

const noValue = "\u2014";
const outcomes: Record<CallOutcome, string> = {
  scheduled: "bg-paper-deep text-ink-soft",
  connected: "bg-mint text-forest",
  "demo-booked": "bg-mint text-forest",
  voicemail: "bg-gold-soft text-amber-900",
  "no-answer": "bg-clay/10 text-clay",
  other: "bg-paper-deep text-ink-soft",
};

export function CallsPage() {
  const { state, user } = useCrm();
  const { toast } = useToast();
  const [entries, setEntries] = useState<SalesActivityEntry[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<{ entry?: SalesActivityEntry }>();
  const [now, setNow] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [owner, setOwner] = useState("");
  const [outcome, setOutcome] = useState("");

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    listCalls().then(
      (data) => { if (active) setEntries(data); },
      (caught: Error) => { if (active) setError(caught.message); },
    );
    return () => { active = false; };
  }, [user?.id, attempt]);

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);

  const team = new Map(state.insights.team.map((person) => [person.id, person]));
  const rows = [...(entries ?? [])].sort((a, b) => {
    const aScheduled = callOutcome(a) === "scheduled";
    const bScheduled = callOutcome(b) === "scheduled";
    if (aScheduled !== bScheduled) return aScheduled ? -1 : 1;
    return aScheduled ? activityTimestamp(a).localeCompare(activityTimestamp(b)) : activityTimestamp(b).localeCompare(activityTimestamp(a));
  });
  const owners = new Map(rows.map((entry) => [entry.actorId, entry.actor]));
  const term = search.trim().toLowerCase();
  const matching = rows.filter((entry) =>
    (!outcome || callOutcome(entry) === outcome) &&
    (!direction || (entry.call?.direction ?? "unknown") === direction) &&
    (!owner || entry.actorId === owner) &&
    (!term || [entry.title, entry.detail, entry.call?.contactName, entry.call?.company, entry.link?.name, entry.actor]
      .some((value) => value?.toLowerCase().includes(term))));
  const pagination = usePagination(matching, JSON.stringify([term, direction, owner, outcome]));
  const metrics = summarizeCalls(entries ?? [], now);
  const count = (value: number) => entries ? value.toLocaleString("en-IN") : noValue;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / Calls" title="Calls" description="Logged and scheduled calls."
        actions={<button type="button" className="btn-primary" disabled={!user || !entries} onClick={() => setForm({})}><PhoneOutgoing aria-hidden="true" className="size-4" /> New Call</button>}
      />
      <SummaryCards className="xl:grid-cols-4" stats={[
        { label: "Today", value: count(metrics.todayCount), icon: <Phone className="size-4" />, accent: "#3978ae" },
        { label: "Connect rate", value: metrics.rate == null ? noValue : `${metrics.rate}%`, hint: "Last 30 days", icon: <PhoneIncoming className="size-4" />, accent: "#2f7a54" },
        { label: "Avg duration", value: metrics.average == null ? noValue : callDuration(metrics.average), hint: "Connected calls in the last 30 days", icon: <Clock3 className="size-4" />, accent: "#9b641d" },
        { label: "Demos booked", value: count(metrics.demos), hint: "Last 30 days", icon: <CalendarCheck className="size-4" />, accent: "#7659a7" },
      ]} />
      <section className="card overflow-hidden" aria-label="Call history">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label="Search calls" placeholder="Search contact, company or notes">
            <select aria-label="Call direction" className="select w-auto py-2 text-[11.5px]" value={direction} onChange={(event) => setDirection(event.target.value)}>
              <option value="">All directions</option>
              <option value="inbound">Inbound</option>
              <option value="outbound">Outbound</option>
              <option value="unknown">Direction unavailable</option>
            </select>
            <select aria-label="Call owner" className="select w-auto max-w-full py-2 text-[11.5px]" value={owner} onChange={(event) => setOwner(event.target.value)}>
              <option value="">All owners</option>
              {[...owners].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            {(search || direction || owner || outcome) && <button type="button" className="btn-ghost text-xs" onClick={() => {
              setSearch(""); setDirection(""); setOwner(""); setOutcome("");
            }}>Clear filters</button>}
          </SearchFilters>
          <Tabs items={[
            { id: "", label: "All", count: entries ? rows.length : undefined },
            ...Object.entries(callOutcomeLabels).map(([id, label]) => ({
              id, label, count: entries ? rows.filter((entry) => callOutcome(entry) === id).length : undefined,
            })),
          ]} value={outcome} onChange={setOutcome} layoutId="call-outcome-tabs" />
        </div>
        {error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <p className="text-clay">{error}</p>
            <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Retry</button>
          </div>
        ) : !entries ? <p role="status" className="p-5 text-sm text-muted">Loading calls...</p> : !matching.length ? (
          <div className="p-4"><EmptyState title={rows.length ? "No calls match your filters" : "No calls recorded yet"} icon={<Phone aria-hidden="true" className="size-5" />} /></div>
        ) : (
          <>
            <table role="table" className="block w-full text-left text-sm lg:table lg:table-fixed">
              <thead role="rowgroup" className="sr-only bg-paper/60 text-xs uppercase tracking-wide text-muted lg:not-sr-only lg:table-header-group">
                <tr role="row">
                  <th scope="col" className="w-[9%] px-4 py-3">Direction</th>
                  <th scope="col" className="w-[20%] px-2 py-3">Contact</th>
                  <th scope="col" className="w-[20%] px-2 py-3">Company</th>
                  <th scope="col" className="w-[10%] px-2 py-3">Duration</th>
                  <th scope="col" className="w-[15%] px-2 py-3">Outcome</th>
                  <th scope="col" className="w-[9%] px-2 py-3">Owner</th>
                  <th scope="col" className="w-[13%] px-2 py-3">When</th>
                  <th scope="col" className="w-20"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="block divide-y divide-line lg:table-row-group">
                {pagination.items.map((entry) => {
                  const call = entry.call;
                  const outcome = callOutcome(entry);
                  const person = team.get(entry.actorId);
                  const initials = person?.initials ?? entry.actor.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
                  const when = activityTimestamp(entry);
                  const Icon = outcome === "no-answer" ? PhoneMissed : call?.direction === "outbound" ? PhoneOutgoing : call?.direction === "inbound" ? PhoneIncoming : Phone;
                  const direction = call?.direction === "inbound" ? "Inbound" : call?.direction === "outbound" ? "Outbound" : "Direction unavailable";
                  const company = call?.company ?? (entry.link?.kind === "company" ? entry.link.name : undefined);
                  return (
                    <tr key={entry.id} role="row" className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3 hover:bg-mint/15 lg:table-row lg:p-0">
                      <td role="cell" className="col-start-1 row-start-1 lg:px-4 lg:py-4">
                        <span title={direction} className={`grid size-8 place-items-center rounded-full ${outcome === "no-answer" ? "bg-clay/10 text-clay" : "bg-mint/65 text-forest"}`}><Icon aria-hidden="true" className="size-4" /><span className="sr-only">{direction}</span></span>
                      </td>
                      <td role="cell" className="col-start-2 row-start-1 min-w-0 break-words font-semibold text-ink lg:px-2">
                        {entry.link?.kind === "contact" ? <Link className="text-forest hover:underline" href={documentRecordHref(entry.link.kind, entry.link.id)}>{call?.contactName ?? entry.link.name}</Link>
                          : <button type="button" className="text-left hover:text-forest hover:underline" onClick={() => setForm({ entry })}>{call?.contactName ?? entry.title}</button>}
                      </td>
                      <td role="cell" className="col-start-2 row-start-2 break-words text-xs text-muted lg:px-2 lg:text-sm">
                        {entry.link?.kind === "company" ? <Link className="text-forest hover:underline" href={documentRecordHref(entry.link.kind, entry.link.id)}>{company}</Link> : company ?? noValue}
                      </td>
                      <td role="cell" className="col-start-2 row-start-4 py-0.5 text-xs tabular text-muted lg:px-2 lg:text-sm">
                        {call?.durationSeconds == null ? <span className="hidden lg:inline">{noValue}</span> : <><span className="lg:sr-only">Duration </span>{callDuration(call.durationSeconds)}</>}
                      </td>
                      <td role="cell" className="col-start-2 row-start-5 py-0.5 lg:px-2"><span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${outcomes[outcome]}`}>{callOutcomeLabels[outcome]}</span></td>
                      <td role="cell" className="col-start-2 row-start-6 pt-1 lg:px-2 lg:pt-0"><Avatar initials={initials} name={entry.actor} size="xs" /></td>
                      <td role="cell" className="col-start-2 row-start-3 text-xs text-muted lg:px-2">
                        <time dateTime={when} title={formatOptionalDateTime(when)}>{outcome === "scheduled" ? formatOptionalDateTime(when) : timeAgoWithReference(when, now.toISOString())}</time>
                      </td>
                      <td role="cell" className="col-start-3 row-start-1 lg:px-1">
                        <div className="flex gap-1">
                          {call?.recordingUrl && <a href={call.recordingUrl} target="_blank" rel="noopener noreferrer" className="icon-btn size-7" aria-label="Play recording" title="Play recording"><CirclePlay aria-hidden="true" className="size-4" /></a>}
                          <button type="button" className="icon-btn size-7" aria-label={`Edit call with ${call?.contactName ?? entry.title}`} title="Edit call" onClick={() => setForm({ entry })}><Pencil aria-hidden="true" className="size-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {entries && !error && <Pagination label="Call history pages" {...pagination}
          summary={pagination.total > 0
            ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching calls</>
            : "0 matching calls"} />}
      </section>
      {form && <CallForm entry={form.entry} onClose={() => setForm(undefined)} onSaved={(entry) => {
        setEntries((current) => [...(current ?? []).filter(({ id }) => id !== entry.id), entry]);
        toast({ title: form.entry ? "Call updated" : entry.call?.outcome === "scheduled" ? "Call scheduled" : "Call logged" });
        setForm(undefined);
      }} />}
    </div>
  );
}
