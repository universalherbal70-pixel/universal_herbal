"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Activity, CalendarDays, ClipboardCheck, Mail, Phone, Plus, StickyNote, X } from "lucide-react";
import type { BusinessAccount, Customer, CrmTask, QuoteRecord, MailMessage, SalesActivityEntry, SessionUser } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { TaskPriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import { getSalesActivity, listMail, listTasks } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { activityTimestamp, activityType } from "@/lib/sales-activity";
import { taskRecordHref } from "@/lib/tasks";
import { formatOptionalDate, formatOptionalDateTime } from "@/lib/utils";
import type { pipelineDeal } from "@/lib/deals";
import { CompanyTimeline } from "./company-timeline";
import { LogActivityModal } from "./log-activity-modal";

const typeStyles = {
  call: { label: "Call", icon: Phone, color: "#3978ae" },
  email: { label: "Email", icon: Mail, color: "#9b641d" },
  meeting: { label: "Meeting", icon: CalendarDays, color: "#2f7a54" },
  task: { label: "Task", icon: ClipboardCheck, color: "#7659a7" },
  note: { label: "Note", icon: StickyNote, color: "#856048" },
};
const day = 86_400_000;
const count = (value: number) => value.toLocaleString("en-IN");

function logRow(entry: SalesActivityEntry) {
  return {
    recordingUrl: entry.call?.recordingUrl ?? entry.meeting?.recordingUrl,
    meeting: entry.meeting, call: entry.call,
    id: `log-${entry.id}`, subject: entry.title, detail: entry.detail,
    type: activityType(entry.kind), link: entry.link, ownerId: entry.actorId,
    ownerName: entry.actor, date: activityTimestamp(entry), dateOnly: false,
    occurredAt: activityTimestamp(entry), scheduled: entry.call?.outcome === "scheduled", task: undefined as CrmTask | undefined,
    mailStatus: undefined, relatedName: entry.link?.name ?? entry.call?.company,
  };
}

function taskRow(task: CrmTask) {
  return {
    id: `task-${task.id}`, subject: task.title, detail: task.description,
    type: "task" as const, link: task.link, ownerId: task.assigneeId,
    ownerName: task.assigneeName ?? "Unassigned",
    date: task.completedAt ?? task.dueAt ?? task.dueDate ?? task.createdAt,
    dateOnly: !task.completedAt && !task.dueAt && !!task.dueDate,
    occurredAt: task.completedAt ?? task.createdAt, scheduled: false, task,
    mailStatus: undefined, relatedName: task.link?.name,
  };
}

const mailStatuses = { inbox: "Received", sent: "Sent", drafts: "Draft", scheduled: "Scheduled" };

// A local activity reset can retain original mailbox messages and tasks.
const resetAt = Date.parse(process.env.NEXT_PUBLIC_CRM_ACTIVITY_RESET_AT ?? "");
function sinceReset(row: { createdAt: string }) {
  return Number.isNaN(resetAt) || Date.parse(row.createdAt) >= resetAt;
}

function mailRow(message: MailMessage, user: SessionUser) {
  return {
    id: `log-${message.id}`, subject: message.subject, detail: message.body,
    type: "email" as const, link: undefined, ownerId: user.id, ownerName: user.name,
    date: message.scheduledAt ?? message.createdAt, dateOnly: false, occurredAt: message.createdAt,
    scheduled: message.folder === "drafts" || message.folder === "scheduled", task: undefined,
    mailStatus: mailStatuses[message.folder], relatedName: message.senderName ?? message.address,
  };
}

export type RecordScope = {
  salesOrder?: import("@herbal/types").Order;
  sample?: import("@herbal/types").SampleRequest;
  quotes?: QuoteRecord[];
  quoteError?: string;
  contacts?: Customer[];
  deals?: ReturnType<typeof pipelineDeal>[];
  account?: BusinessAccount;
  contact?: { id: string; name: string };
  deal?: { id: string; name: string; kind: "deal" | "lead"; createdAt: string; email: string };
  records: Set<string>;
  emails: Set<string>;
  uniqueName?: string;
  quickKind?: SalesActivityEntry["kind"];
  closeQuickAction: () => void;
}

export function AllActivities({ company }: { company?: RecordScope }) {
  const { state, user } = useCrm();
  const params = useSearchParams();
  const selectedId = company ? null : params.get("activity");
  const [data, setData] = useState<{ userId: string; entries: SalesActivityEntry[]; tasks: CrmTask[]; mail: MailMessage[]; now: string }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [owner, setOwner] = useState("");
  const [logging, setLogging] = useState(false);
  const [logKind, setLogKind] = useState<SalesActivityEntry["kind"]>();

  useEffect(() => {
    function refreshOnReturn() {
      if (document.visibilityState === "visible") setAttempt((current) => current + 1);
    }
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => document.removeEventListener("visibilitychange", refreshOnReturn);
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void Promise.allSettled([getSalesActivity(true), listTasks(), listMail()]).then(([activity, tasks, mail]) => {
      if (!active) return;
      const failed = [
        activity.status === "rejected" && "activity logs",
        tasks.status === "rejected" && "tasks",
        mail.status === "rejected" && "email",
      ].filter(Boolean);
      setError(failed.length ? `Could not load ${failed.join(", ")}.` : "");
      if (failed.length === 3) return;
      setData({
        userId,
        entries: activity.status === "fulfilled" ? activity.value.entries.filter(sinceReset) : [],
        now: activity.status === "fulfilled" ? activity.value.now : new Date().toISOString(),
        tasks: tasks.status === "fulfilled" ? tasks.value.filter(sinceReset) : [],
        mail: mail.status === "fulfilled" ? mail.value.filter(sinceReset) : [],
      });
    });
    return () => { active = false; };
  }, [attempt, userId]);

  const current = data?.userId === userId ? data : undefined;
  const mailById = new Map((current?.mail ?? []).map((message) => [message.id, message]));
  const logs = current?.entries ?? [];
  const loggedIds = new Set(logs.map(({ id }) => id));
  // Prefer the editable task over its original completion log.
  const taskIds = new Set(current?.tasks.map(({ id }) => id));
  const entries = logs.filter((entry) => {
    if (entry.kind === "task" && taskIds.has(entry.id)) return false;
    const message = mailById.get(entry.id);
    if (message?.trashed) return false;
    if (!company) return true;
    if (entry.link) return company.records.has(`${entry.link.kind}:${entry.link.id}`);
    if (entry.recordId) return company.records.has(`${entry.recordKind}:${entry.recordId}`);
    return (company.uniqueName && entry.call?.company?.trim().toLowerCase() === company.uniqueName)
      || company.emails.has(message?.address?.trim().toLowerCase() ?? "");
  });
  const rows = [
    ...entries.map((entry) => {
      const message = mailById.get(entry.id);
      const row = logRow(entry);
      return message ? {
        ...row,
        mailStatus: mailStatuses[message.folder],
        relatedName: row.relatedName ?? message.senderName ?? message.address,
      } : row;
    }),
    ...(current?.tasks ?? []).filter(({ link }) =>
      !company || (link && company.records.has(`${link.kind}:${link.id}`))).map(taskRow),
    ...(user ? (current?.mail ?? []).filter((message) => !message.trashed && !loggedIds.has(message.id)
      && (!company || company.emails.has(message.address?.trim().toLowerCase() ?? ""))).map((message) => mailRow(message, user)) : []),
  ];
  const owners = new Map<string, string>();
  for (const row of rows) if (row.ownerId) owners.set(row.ownerId, row.ownerName);
  const team = new Map(state.insights.team.map((person) => [person.id, person]));
  const query = search.trim().toLocaleLowerCase();
  const filtered = rows.filter((row) =>
    (!type || row.type === type) &&
    (!owner || (owner === "unassigned" ? !row.ownerId : owner === row.ownerId)) &&
    (!query || [row.subject, row.detail, row.relatedName, row.ownerName].some((value) => value?.toLocaleLowerCase().includes(query))),
  ).sort((first, second) =>
    Number(second.id === selectedId) - Number(first.id === selectedId) ||
    second.date.localeCompare(first.date) || first.id.localeCompare(second.id)
  );
  const selected = rows.find((row) => row.id === selectedId);
  const pagination = usePagination(filtered, JSON.stringify([query, type, owner, selectedId]));
  const closeLog = () => {
    setLogging(false);
    setLogKind(undefined);
    company?.closeQuickAction();
  };
  const modal = (logging || company?.quickKind) && <LogActivityModal full company={company?.account} contact={company?.contact} deal={company?.deal} initialKind={company?.quickKind ?? logKind} onClose={closeLog} onSaved={(entry) => {
        setData((current) => current && { ...current, entries: [entry, ...current.entries], now: entry.createdAt });
        closeLog();
      }} />;

  if (company) return (
    <>
      <CompanyTimeline key={company.account?.id ?? company.contact?.id ?? company.deal?.id}
        scope={company} rows={rows} now={current?.now} owners={owners}
        error={error} onRefresh={() => setAttempt(n => n + 1)}
        onLog={(kind) => { setLogKind(kind); setLogging(true); }} />
      {modal}
    </>
  );

  const now = Date.parse(current?.now ?? "");
  const cutoff = now - 30 * day;
  const period = rows.filter((row) => {
    const event = Date.parse(row.occurredAt);
    return !row.scheduled && event >= cutoff && event <= now;
  });
  const prior = rows.filter((row) => {
    const event = Date.parse(row.occurredAt);
    return !row.scheduled && event >= cutoff - 30 * day && event < cutoff;
  });
  const change = prior.length ? Math.round((period.length / prior.length - 1) * 100) : null;
  const metric = (kind: "call" | "email" | "meeting") => current ? count(period.filter((row) => row.type === kind).length) : "\u2014";

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / All" title="All Activities" description="Browse your CRM calls, emails, meetings, tasks, and notes."
        actions={<>
          <Link className="btn-secondary" href="/dashboard/activity">Activity Dashboard</Link>
          <Link className="btn-secondary" href="/activity/email/compose"><Mail className="size-4" /> Compose email</Link>
          <button type="button" className="btn-primary" disabled={!user || !current} onClick={() => setLogging(true)}><Plus aria-hidden="true" className="size-4" /> Log Activity</button>
        </>}
      />
      <SummaryCards className="xl:grid-cols-4" stats={[
        { label: "Total (30d)", value: current ? count(period.length) : "\u2014", hint: change === null ? undefined : `${change > 0 ? "+" : ""}${change}% vs. previous 30 days`, icon: <Activity className="size-4" />, accent: "#2f7a54" },
        { label: "Calls", value: metric("call"), icon: <Phone className="size-4" />, accent: typeStyles.call.color },
        { label: "Emails", value: metric("email"), icon: <Mail className="size-4" />, accent: typeStyles.email.color },
        { label: "Meetings", value: metric("meeting"), icon: <CalendarDays className="size-4" />, accent: typeStyles.meeting.color },
      ]} />
      <section className="card overflow-hidden" aria-label="Activity list">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          {selected && (
            <Link href="/activity/all" replace scroll={false} aria-label="Clear selected activity"
              className="inline-flex max-w-full items-center gap-2 self-start rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100">
              <span className="truncate">Selected {typeStyles[selected.type].label.toLowerCase()} &middot; {selected.subject}</span>
              <X aria-hidden="true" className="size-4 shrink-0" />
            </Link>
          )}
          <SearchFilters search={search} onSearch={setSearch} label="Search activities" placeholder="Search activities or related records">
            <select className="select w-auto max-w-full py-2 text-[11.5px]" aria-label="Activity owner" value={owner} onChange={(event) => setOwner(event.target.value)}>
              <option value="">All owners</option>
              {[...owners].sort((a, b) => a[1].localeCompare(b[1])).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
              {rows.some((row) => !row.ownerId) && <option value="unassigned">Unassigned</option>}
            </select>
            {(search || type || owner) && <button type="button" className="btn-ghost text-xs" onClick={() => { setSearch(""); setType(""); setOwner(""); }}>Clear filters</button>}
          </SearchFilters>
          <Tabs items={[
            { id: "", label: "All", count: current ? rows.length : undefined },
            ...Object.entries(typeStyles).map(([id, { label }]) => ({
              id, label: `${label}s`, count: current ? rows.filter((row) => row.type === id).length : undefined,
            })),
          ]} value={type} onChange={setType} layoutId="activity-type-tabs" />
        </div>
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <p className="text-clay">{error}</p>
            <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry</button>
          </div>
        )}
        {!current ? (
          !error && <p role="status" className="p-5 text-sm text-muted">Loading activities...</p>
        ) : !filtered.length ? (
          <div className="p-4"><EmptyState title={rows.length ? "No activities match your filters" : "No activities recorded yet"} /></div>
        ) : (
          <>
            <table role="table" className="block w-full text-left text-sm lg:table lg:table-fixed">
              <thead role="rowgroup" className="sr-only bg-paper/60 text-xs uppercase tracking-wide text-muted lg:not-sr-only lg:table-header-group">
                <tr role="row">
                  <th scope="col" className="w-[9%] px-4 py-3">Type</th>
                  <th scope="col" className="w-[31%] px-2 py-3">Subject</th>
                  <th scope="col" className="w-[21%] px-2 py-3">Related to</th>
                  <th scope="col" className="w-[13%] px-2 py-3">Owner</th>
                  <th scope="col" className="w-[16%] px-2 py-3">Date</th>
                  <th scope="col" className="w-[10%] px-2 py-3">Status</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="block divide-y divide-line lg:table-row-group">
                {pagination.items.map((row) => {
                  const style = typeStyles[row.type];
                  const Icon = style.icon;
                  const person = row.ownerId ? team.get(row.ownerId) : undefined;
                  const initials = person?.initials ?? row.ownerName.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
                  return (
                    <tr key={row.id} role="row" aria-selected={row.id === selectedId} className="aria-selected:bg-blue-50 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3 hover:bg-mint/15 lg:table-row lg:p-0">
                      <td role="cell" className="col-start-1 row-start-1 lg:px-4 lg:py-3">
                        <span className="grid size-8 place-items-center rounded-full" title={style.label} style={{ backgroundColor: `${style.color}18`, color: style.color }}>
                          <Icon aria-hidden="true" className="size-4" /><span className="sr-only">{style.label}</span>
                        </span>
                      </td>
                      <td role="cell" className="col-start-2 row-start-1 min-w-0 pb-1 lg:px-2 lg:py-3">
                        <p className="break-words font-semibold text-ink">{row.link?.kind === "company" ? <Link className="hover:underline" href={taskRecordHref("company", row.link.id)}>{row.subject}</Link> : row.subject}</p>
                        {row.task ? <div className="mt-1"><TaskPriorityBadge priority={row.task.priority} /></div>
                          : row.detail && <p className={row.id === selectedId ? "whitespace-pre-wrap break-words text-sm text-ink" : "line-clamp-2 break-words text-xs text-muted"}>{row.detail}</p>}
                      </td>
                      <td role="cell" className="col-start-2 row-start-2 break-words text-xs text-muted lg:px-2">
                        {row.link ? <Link className="text-forest hover:underline" href={taskRecordHref(row.link.kind, row.link.id)}>{row.link.name}</Link> : row.relatedName || <span className="hidden lg:inline">Unlinked</span>}
                      </td>
                      <td role="cell" className="col-start-2 row-start-4 pt-1 lg:px-2 lg:pt-0">
                        <span className="flex items-center gap-1.5 text-xs text-muted" title={row.ownerName}>
                          {row.ownerId && <Avatar initials={initials} name={row.ownerName} size="xs" />}
                          <span className="truncate">{row.ownerName}</span>
                        </span>
                      </td>
                      <td role="cell" className="col-start-2 row-start-3 text-xs text-muted lg:px-2">
                        <time dateTime={row.date}>{row.dateOnly ? formatOptionalDate(`${row.date}T00:00:00`) : formatOptionalDateTime(row.date)}</time>
                      </td>
                      <td role="cell" className="col-start-3 row-start-1 lg:px-2">
                        {row.task ? <TaskStatusBadge status={row.task.status} /> : <span className="inline-block rounded-full bg-mint px-2 py-0.5 text-[10px] font-bold text-forest">{row.mailStatus ?? (row.type === "task" ? "Done" : row.scheduled || (row.type === "meeting" && Date.parse(row.date) > now) ? "Scheduled" : "Logged")}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {current && <Pagination label="Activity pages" {...pagination} />}
      </section>
      {modal}
    </div>
  );
}
