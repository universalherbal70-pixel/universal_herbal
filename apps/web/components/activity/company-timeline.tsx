"use client";

import { ApiOptions } from "@/components/ui/api-options";
import { EditableContent, type EditableLog } from "./edit-activity";
import { MeetingCard } from "./meeting-card";
import { CallCard } from "./call-card";
import { EmailCard } from "./email-card";
import { NoteCard } from "./note-card";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { DealLineItems, DealProducts } from "@/components/deals/deal-products";
import { Briefcase, CalendarDays, ClipboardCheck, Clock, Mail, Phone, Search, SlidersHorizontal, SquarePen, Trophy, Video } from "lucide-react";
import { quoteMoney, quoteTotals, quotesPath } from "@/components/quotes/quotes";
import { brand } from "@herbal/config";
import { currency } from "@herbal/shared";
import type { CallDetails, CrmTask, MailMessage, DocumentLink, MeetingDetails, SalesActivityKind } from "@herbal/types";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { TaskCard, taskGroup } from "./task-card";
import { compareTasks } from "@/lib/tasks";
import { listDocuments } from "@/lib/api";
import { dealStageLabel } from "@/lib/deals";
import { sampleNumber } from "@/lib/sample-requests";
import { cn } from "@/lib/utils";
import type { RecordScope } from "./all-activities";
import { ComposeMail } from "./compose-mail";
import { MeetingForm } from "./meeting-form";
import { CompanyActivityFilters, matchesActivityFilters, type ActivityFilters } from "./company-activity-filters";

const styles = {
  email: [Mail, "bg-amber-400 text-amber-950"],
  call: [Phone, "bg-cyan-400 text-cyan-950"],
  meeting: [Video, "bg-emerald-600 text-white"],
  note: [SquarePen, "border border-blue-900 bg-surface text-blue-900"],
  task: [ClipboardCheck, "bg-violet-600 text-white"],
  created: [Clock, "bg-blue-900 text-white"],
  won: [Trophy, "bg-emerald-600 text-white"],
  deal: [Briefcase, "bg-blue-900 text-white"],
} as const;

interface TimelineRow {
  onTaskSaved?: (task: CrmTask) => void;
  edit?: () => void;
  remove?: () => void;
  saveNote?: (subject: string, detail: string) => Promise<void>;
  email?: EditableLog;
  address?: string;
  onEmailSaved?: (subject: string, body: string) => void;
  id: string;
  type: keyof typeof styles;
  subject: string;
  detail?: string;
  ownerName: string;
  ownerId?: string | null;
  createdAt?: string;
  date: string;
  dateOnly: boolean;
  relatedName?: string;
  mailStatus?: string;
  task?: CrmTask;
  recordingUrl?: string;
  addComment?: (text: string) => Promise<void>;
  meetingComments?: import("@herbal/types").MeetingComment[];
  meeting?: MeetingDetails;
  call?: CallDetails;
  callResult?: CallDetails["outcome"];
  link?: CrmTask["link"];
  href?: string;
}

const day = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, dateStyle: "medium" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, timeStyle: "short" });
const actionStyle = "inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900 hover:bg-blue-100";

const month = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, month: "long", year: "numeric" });

type TaskActions = { onEditTask?: (task: CrmTask) => void };

function Timeline({ events, groupTasks, now, compact = false, collapsed = false, scrollAfterTwo = false, groupByCreation = false }: { groupTasks: boolean; now?: string; events: TimelineRow[]; compact?: boolean; collapsed?: boolean; scrollAfterTwo?: boolean; groupByCreation?: boolean }) {
  const current = new Date(now ?? 0);
  const heading = (row: TimelineRow) => groupTasks ? row.task ? taskGroup(row.task, current) : "Logged tasks" : month.format(Date.parse(groupByCreation ? row.createdAt ?? row.date : row.date));
  const listRef = useRef<HTMLOListElement>(null);
  const scrollable = scrollAfterTwo && events.length > 2;
  const firstId = events[0]?.id;
  const secondId = events[1]?.id;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!scrollable || !list) return;
    const [first, second] = list.children;
    const resize = () => {
      const height = second.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop;
      list.style.maxHeight = Math.ceil(height) + "px";
    };
    list.scrollTop = 0;
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(first);
    observer.observe(second);
    return () => {
      observer.disconnect();
      list.style.removeProperty("max-height");
    };
  }, [scrollable, firstId, secondId]);
  return (
    <ol ref={listRef} tabIndex={scrollable ? 0 : undefined} aria-label={scrollable ? "Record " + events[0].type + "s" : undefined}
      className={cn(compact ? "space-y-3" : "relative space-y-4 before:absolute before:inset-y-3 before:left-4 before:w-px before:bg-line",
        scrollable && "overflow-y-auto pr-2 [scrollbar-gutter:stable]")}>
      {events.map((row, index) => {
        const [Icon, color] = styles[row.type];
        const stamp = Date.parse(row.date);
        const href = row.href ?? (row.type === "created" ? undefined : `/activity/all?activity=${encodeURIComponent(row.id)}`);
        return (
          <li key={row.id} className={compact ? "" : "relative flex items-start gap-2"}>
            {compact && (!index || heading(row) !== heading(events[index - 1])) && <h2 className="mb-3 mt-5 text-base font-medium">{heading(row)}</h2>}
            {!compact && <span className={cn("mt-1 grid size-8 shrink-0 place-items-center rounded-full", color)}><Icon aria-hidden="true" className="size-4" /></span>}
            {row.task ? <TaskCard task={row.task} now={current} collapsed={collapsed} edit={row.edit} remove={row.remove} onSaved={row.onTaskSaved} />
              : row.type === "meeting" ? <MeetingCard row={row} collapsed={collapsed} />
              : row.type === "note" ? <NoteCard row={row} collapsed={collapsed} /> : row.type === "call" ? <CallCard row={row} collapsed={collapsed} /> : row.type === "email" ? <EmailCard row={row} collapsed={collapsed} /> : <article className="min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <EditableContent label={row.type} onDelete={row.remove} onEdit={collapsed || !row.detail ? row.edit : undefined}>
                <h3 className="font-semibold text-ink">
                  {href ? <Link href={href} className="hover:underline">{row.subject}</Link> : row.subject}
                </h3>
                </EditableContent>
                <time className="text-xs text-muted" dateTime={row.date}>{day.format(stamp)}{!row.dateOnly && ` · ${clock.format(stamp)}`}</time>
              </div>
              {!collapsed && <>
              {row.detail && <div className="mt-1">
                <EditableContent label={row.type} onDelete={row.remove} onEdit={row.edit}>
                  <p className="whitespace-pre-wrap leading-relaxed text-ink">{row.detail}</p>
                </EditableContent>
              </div>}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">


                {row.ownerName}
              </div>


              </>}
            </article>}
          </li>
        );
      })}
    </ol>
  );
}

function RecordSummary({ scope, now }: { scope: RecordScope; now?: string }) {
  const { account, contact } = scope;
  const deals = scope.deals ?? [];
  const wins = deals.filter(row => row.stage === "won").sort((a,b) =>
    (b.actualCloseAt ?? b.createdAt).localeCompare(a.actualCloseAt ?? a.createdAt)).slice(0, 5);
  const risks = deals.filter(row => row.stage === "lost" ||
    (row.stage !== "won" && now && day.format(new Date(row.expectedCloseAt)) !== day.format(new Date(now)) && Date.parse(row.expectedCloseAt) < Date.parse(now)));
  const location = account && [account.billingAddress?.city ?? account.site, account.billingAddress?.state, account.billingAddress?.country].filter(Boolean).join(", ");
  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <section>
        <h2 className="mb-1 text-base font-semibold">About</h2>
        {account ? <>
          <p className="text-muted">{account.name}{account.industry && ` operates in ${account.industry}`}{location && ` · ${location}`}</p>
          <p className="text-muted">{[account.employees != null && `${account.employees} employees`, account.ownerName && `Owner: ${account.ownerName}`, account.website].filter(Boolean).join(" · ")}</p>
        </> : contact && <>
          <p className="text-muted">{[contact.name, contact.company].filter(Boolean).join(" \u00b7 ")}</p>
          <p className="text-muted">{[contact.ownerName && "Owner: " + contact.ownerName, contact.email, contact.phone, contact.website].filter(Boolean).join(" \u00b7 ")}</p>
        </>}
      </section>
      {[{ title: "Recent Wins", rows: wins, empty: "No won deals recorded." }, { title: "Risks", rows: risks, empty: "No lost or overdue deals." }].map(group => (
        <section key={group.title}>
          <h2 className="mb-1 text-base font-semibold">{group.title}</h2>
          {!group.rows.length && <p className="text-muted">{group.empty}</p>}
          <ul className="list-disc space-y-1 pl-5">
            {group.rows.map(row => <li key={row.id}><Link href={row.href} className="hover:underline">{row.name}</Link> · {currency(row.value)} · {row.stage === "won" ? "Closed Won" : row.stage === "lost" ? "Closed Lost" : "Overdue"}</li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function CompanyTimeline({ reveal, scope, availableDrafts = [], rows, now, owners, error, onRefresh, onLog, onEditTask }: TaskActions & {
  reveal?: React.RefObject<((tab: string) => void) | null>;
  availableDrafts?: MailMessage[];
  scope: RecordScope; rows: TimelineRow[]; now?: string; owners: Map<string, string>;
  error: string; onRefresh: () => void; onLog: (kind?: SalesActivityKind) => void;
}) {
  const { account, contact, deal, deals = [] } = scope;
  const record: DocumentLink = account ? { kind: "company", id: account.id, name: account.name }
    : contact ? { kind: "contact", id: contact.id, name: contact.name } : deal!;
  const isDeal = deal?.kind === "deal";
  const lineCount = scope.dealDetails?.lineItems?.length || (scope.dealDetails?.requestedItem ? 1 : 0);
  const workspace = isDeal || Boolean(account || contact);
  const quotes = scope.quotes ?? [];
  const products = quotes.flatMap(quote => quote.lines
    .filter(line => line.product.trim() || line.productId || Number(line.unitPrice))
    .map(line => ({ line, quote })));
  const sample = scope.sample;
  const salesOrder = scope.salesOrder;
  const orderWorkspace = Boolean(sample || salesOrder);
  const showFilesTab = !orderWorkspace && !workspace;
  const [includeRelated, setIncludeRelated] = useState(false);
  const [collapsed, setCollapsed] = useState(workspace);
  const [activityType, setActivityType] = useState("");
  const [tab, setTab] = useState(sample || workspace ? "All activities" : "Timeline");
  const [fileCount, setFileCount] = useState<number>();
  const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState<MailMessage>();
  const [dialog, setDialog] = useState<"email" | "meeting">();
  const [filters, setFilters] = useState(Boolean(sample));
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("");
  const [period, setPeriod] = useState("");
  const [activityFilters, setActivityFilters] = useState<ActivityFilters>({});
  useEffect(() => {
    if (!showFilesTab) return;
    let active = true;
    listDocuments(new URLSearchParams({ recordKind: record.kind, recordId: record.id, template: "false" }))
      .then(result => { if (active) setFileCount(result.total); })
      .catch(() => { if (active) setFileCount(undefined); });
    return () => { active = false; };
  }, [record.kind, record.id, version, showFilesTab]);

  const navigation = useRef<HTMLElement>(null);
  const selectTab = useCallback((label: string) => {
    setTab(label);
    setActivityFilters({});
    setActivityType("");
    setFilters(Boolean(sample));
    setSearch("");
    setOwner("");
    setPeriod("");
    setCollapsed(workspace || label === "Notes");
  }, [sample, workspace]);
  useImperativeHandle(reveal, () => (label: string) => {
    selectTab(label);
    requestAnimationFrame(() => navigation.current?.scrollIntoView({ block: "nearest" }));
  }, [selectTab]);
  useImperativeHandle(scope.activityTabs, () => ({
    open(label) {
      selectTab(label);
      navigation.current?.scrollIntoView({ block: "nearest" });
    },
  }), [selectTab]);

  const sections = ["Catch-up", "Activities"];
  const tabs = sample || workspace ? ["All activities", "Notes", "Emails", "Calls", "Tasks", "Meetings"]
    : ["Timeline", "Emails", "Calls", "Meetings", "Notes", "Files"];
  const types: Record<string, string> = { Emails: "email", Calls: "call", Meetings: "meeting", Notes: "note", Tasks: "task" };
  const counts: Record<string, number | undefined> = { Files: fileCount };
  for (const [label, type] of Object.entries(types)) counts[label] = now ? rows.filter(row => row.type === type).length : undefined;

  const managingTasks = tab === "Tasks" && !!onEditTask;
  const recordWorkspace = Boolean(account || contact) && !orderWorkspace;
  const taskTab = managingTasks && recordWorkspace;
  const noteTab = tab === "Notes" && recordWorkspace;
  const emailTab = tab === "Emails" && recordWorkspace;
  const callTab = tab === "Calls" && recordWorkspace;
  const meetingTab = tab === "Meetings" && recordWorkspace;
  const filteredTab = meetingTab || callTab || taskTab || noteTab || emailTab;
  const searchLabel = meetingTab ? "Search meetings" : callTab ? "Search calls" : emailTab ? "Search emails" : noteTab ? "Search notes" : taskTab ? "Search tasks" : "Search activities";
  const directTasks = rows.filter(row => row.task?.link?.kind === record.kind && row.task.link.id === record.id);
  const events: TimelineRow[] = managingTasks && !includeRelated
    ? directTasks : rows.filter(row => !types[tab] || row.type === types[tab]);
  if (!types[tab]) {
    if (salesOrder) events.push({
      id: "sales-order-" + salesOrder.id, type: "created", subject: "Order " + salesOrder.number + " placed",
      detail: salesOrder.customerName + " - " + currency(salesOrder.total),
      date: salesOrder.createdAt, dateOnly: false, ownerName: "",
    });
    if (sample) {
      const common = { type: "created", ownerName: sample.assigneeName, ownerId: sample.assigneeId, dateOnly: true } as const;
      events.push({ ...common, id: "sample-request", subject: sampleNumber(sample.number) + " requested",
        detail: sample.productName + " · " + sample.quantity, date: sample.requestedOn });
      if (sample.dispatchedOn) events.push({ ...common, id: "sample-dispatch", subject: sampleNumber(sample.number) + " dispatched",
        detail: sample.trackingNumber ?? undefined, date: sample.dispatchedOn });
    }
    for (const quote of quotes) events.push({
      id: "quote-" + quote.id, type: "deal", subject: "Quote " + quote.number + " generated",
      date: quote.createdAt, dateOnly: false, ownerName: quote.owner, href: quotesPath + "/" + quote.id,
      detail: quoteMoney(quoteTotals(quote.lines).total, quote.currency) + " - " + quote.lines.length + " line items",
    });
    if (deal) events.push({ id: "created", type: "created", subject: deal.kind === "lead" ? "Lead created" : "Deal created",
      detail: deal.name, ownerName: "", date: deal.createdAt, dateOnly: false });
    for (const item of deals) events.push({
      id: item.id, type: item.stage === "won" ? "won" : "deal", subject: item.name, href: item.href,
      createdAt: item.createdAt, date: item.actualCloseAt ?? item.createdAt, dateOnly: false, ownerName: item.ownerName ?? "", ownerId: item.ownerId,
      detail: `${dealStageLabel(item.stage)} · ${currency(item.value)}`,
    });
  }
  const tabOwners = meetingTab || callTab || noteTab || emailTab
    ? new Map(events.flatMap(row => row.ownerId ? [[row.ownerId, row.ownerName] as const] : []))
    : owners;
  const query = search.trim().toLowerCase();
  const current = Date.parse(now ?? "");
  const activityDate = (row: TimelineRow) => tab === "All activities" ? row.createdAt ?? row.date : row.date;
  const visible = events.filter(row => {
    const stamp = Date.parse(row.date);
    if (!Number.isFinite(stamp)) return false;
    if (filteredTab && !matchesActivityFilters(row, activityFilters, new Date(current))) return false;
    if (workspace && activityType && row.type !== activityType) return false;
    if (period === "today" && (!now || day.format(stamp) !== day.format(current))) return false;
    if (period === "past" && stamp > current) return false;
    if (period === "future" && stamp <= current) return false;
    return (!owner || (row.ownerId || "unassigned") === owner) &&
      (!query || [row.subject, row.detail, row.ownerName, row.relatedName, row.call?.contactName, row.call?.company, row.meeting?.location, row.meeting?.platform].some(value => value?.toLowerCase().includes(query)));
  }).sort((a, b) => {
    if (taskTab && (a.task || b.task)) {
      if (!a.task || !b.task) return a.task ? -1 : 1;
      return compareTasks(a.task, b.task, "all");
    }
    return Date.parse(activityDate(b)) - Date.parse(activityDate(a)) || b.id.localeCompare(a.id);
  });
  const recordOverview = recordWorkspace && !isDeal;
  const previousNotes = noteTab && !Object.values(activityFilters).some(Boolean)
    ? (scope.relationshipNotes ?? "").split("\n\n").filter(text => text.trim() && text.toLowerCase().includes(query))
    : [];
  const recentOnly = recordOverview && tab === "All activities" && !query && !activityType && !owner && !period;
  const refresh = () => {
    if (recordOverview) selectTab(dialog === "meeting" ? "Meetings" : "Emails");
    setDraft(undefined);
    setDialog(undefined);
    onRefresh();
  };
  return (
    <section className={workspace ? "deal-feed min-w-0" : "card min-w-0 overflow-hidden"} aria-label={`${record.name} details`}>
      {workspace && !orderWorkspace && <div role="group" aria-label="Record sections" className="mb-3 flex overflow-hidden rounded-t-lg border border-line bg-surface">
        {sections.map(name => {
          const active = name === "Activities" ? tabs.includes(tab) : tab === name;
          return <button type="button" key={name} aria-pressed={active} className={cn("min-w-0 flex-1 border-r border-line last:border-0", "py-4 text-sm xl:text-base", active ? "bg-surface font-semibold" : "bg-paper text-muted")}
            onClick={() => selectTab(name === "Activities" ? "All activities" : name)}>{name}</button>;
        })}
      </div>}
      {(!workspace || tabs.includes(tab)) && <nav ref={navigation} className="flex flex-wrap border-b border-line px-1" aria-label="Record details">
        {tabs.map(label => (
          <button key={label} type="button" aria-pressed={tab === label}
            onClick={() => selectTab(label)}
            className={cn("flex items-center gap-1.5 border-b-2 px-3 py-4 text-sm font-medium hover:text-blue-800",
              tab === label ? (sample || workspace ? "border-orange-600 text-ink" : "border-blue-800 text-blue-900") : "border-transparent text-muted")}>
            {recordOverview && label === "All activities" ? "Recent" : label}{label === "Tasks" && onEditTask && now && ` (${directTasks.length})`}
            {!workspace && counts[label] != null && (deal && !isDeal ? <span className="rounded-full bg-paper-deep px-2 py-0.5 text-xs text-ink-soft">{counts[label]}</span> : ` (${counts[label]})`)}
          </button>
        ))}
        {recordOverview && <Link href="/activity/all" className="ml-auto inline-flex min-h-11 items-center px-3 py-3 text-sm font-semibold text-forest hover:underline">
          All activities
        </Link>}
      </nav>}
      <div key={tab} className={cn("min-w-0 space-y-4 [overflow-wrap:anywhere]", workspace ? "px-2 py-4" : "p-4 sm:p-5")}>
        {tab === "Catch-up" ? account ? <RecordSummary scope={scope} now={now} /> : (
          <div className="space-y-5 text-sm">
            {contact ? <RecordSummary scope={scope} now={now} /> : <section>
              <h2 className="text-base font-semibold">{record.name}</h2>
              {deal?.email && <p className="text-muted">{deal.email}</p>}
            </section>}
            <section>
              <h3 className="mb-2 font-semibold">Recent activities</h3>
              {error ? <p role="alert" className="text-clay">{error}</p> : !now ? <p>Loading activities...</p> :
                !rows.length ? <p className="text-muted">No activities yet.</p> :
                <ul className="divide-y divide-line">
                  {[...rows].sort((a,b) => Date.parse(b.createdAt ?? b.date) - Date.parse(a.createdAt ?? a.date)).slice(0,5).map(row => (
                    <li key={row.id}>
                      <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left hover:text-forest"
                        onClick={() => selectTab(tabs.find(label => types[label] === row.type) ?? "All activities")}>
                        <span className="min-w-0 truncate">{row.subject}</span>
                        <time className="shrink-0 text-xs text-muted" dateTime={row.createdAt ?? row.date}>{day.format(new Date(row.createdAt ?? row.date))}</time>
                      </button>
                    </li>
                  ))}
                </ul>}
            </section>
            {contact && <section className="space-y-2">
              <h3 className="font-semibold">Associated deals ({deals.length})</h3>
              {!deals.length && <p className="text-muted">No associated deals.</p>}
              {deals.map(item => <Link key={item.id} href={item.href} className="block rounded-xl border border-line p-4 hover:bg-paper">
                <strong>{item.name}</strong><p className="text-muted">{dealStageLabel(item.stage)} &middot; {currency(item.value)}</p>
              </Link>)}
            </section>}
            {isDeal && <details open className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer font-semibold">Products ({lineCount})</summary>
              {lineCount ? <DealLineItems details={scope.dealDetails} /> : <p className="mt-2 text-muted">No deal products.</p>}
            </details>}
            {isDeal && (scope.quoteError ? <p role="alert" className="text-clay">{scope.quoteError}</p> : <>
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer font-semibold">Quote products ({products.length})</summary>
                {products.length ? <DealProducts products={products} /> : <p className="mt-2 text-muted">No products on linked quotes.</p>}
              </details>
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer font-semibold">Quotes ({quotes.length})</summary>
                {quotes.map(quote => <Link key={quote.id} href={quotesPath + "/" + quote.id} className="block py-3 hover:underline">
                  <strong>{quote.number} &middot; {quote.title}</strong>
                  <p className="text-muted">{quote.status} &middot; {quoteMoney(quoteTotals(quote.lines).total, quote.currency)}</p>
                </Link>)}
                <Link href={quotesPath + "/new?dealId=" + encodeURIComponent(record.id)} className={actionStyle}>Create quote</Link>
              </details>
            </>)}
          </div>
        ) : tab === "Files" ? <DocumentsWorkspace scope={record} onChange={() => setVersion(n => n + 1)} /> : <>
            {managingTasks && !taskTab && <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="btn-primary" onClick={() => onLog("task")}>
                <ClipboardCheck className="size-4" />Add task
              </button>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={includeRelated} onChange={event => setIncludeRelated(event.target.checked)} />
                Include related tasks and logs
              </label>
            </div>}
            {workspace ? <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="relative w-full max-w-60">
                  <input type="search" className="input rounded-full pr-9 text-sm" aria-label={searchLabel} placeholder={searchLabel} value={search} onChange={e => setSearch(e.target.value)} />
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                </label>
                <button type="button" className="text-sm font-semibold" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? "Expand all +" : "Collapse all ▾"}</button>
              </div>
              {filteredTab ? <CompanyActivityFilters key={tab} meetings={meetingTab} onLogMeeting={() => onLog("meeting")} calls={callTab} phone={contact?.phone ?? account?.phone} notes={noteTab} emails={emailTab} onLogEmail={() => onLog("email")} filters={activityFilters} onChange={setActivityFilters} owners={tabOwners}
                includeRelated={includeRelated} onRelated={setIncludeRelated} onCreate={() => meetingTab ? setDialog("meeting") : callTab ? onLog("call-connected") : emailTab ? setDialog("email") : onLog(noteTab ? "note" : "task")} />
              : <div className="flex flex-wrap gap-3 text-sm font-semibold">
                {tab === "All activities" && <select aria-label="Activity" className="max-w-full bg-transparent" value={activityType} onChange={e => setActivityType(e.target.value)}>
                  <option value="">Activity</option>
                  <ApiOptions group="timelineType" />
                  {orderWorkspace ? <option value="created">{sample ? "Sample events" : "Order events"}</option> : <>
                    {isDeal && <option value="created">Created</option>}<option value="deal">{isDeal ? "Quotes" : "Deals"}</option>
                  </>}
                  {!orderWorkspace && !isDeal && <option value="won">Won deals</option>}
                </select>}
                <select aria-label="Activity date" className="max-w-full bg-transparent" value={period} onChange={e => setPeriod(e.target.value)}>
                  <option value="">Activity date</option><ApiOptions group="activityDate" />
                </select>
                <select aria-label="Activity assigned to" className="max-w-full bg-transparent" value={owner} onChange={e => setOwner(e.target.value)}>
                  <option value="">Activity assigned to</option><option value="unassigned">Unassigned</option>
                  {[...owners].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>}
            </> : <>
            <div className="flex flex-wrap items-center gap-2">
              {deal ? <>
                <button className={actionStyle} onClick={() => onLog("note")}><SquarePen className="size-4" />{isDeal ? "Note" : "Add Note"}</button>
                <button className={actionStyle} onClick={() => onLog("call-connected")}><Phone className="size-4" />{isDeal ? "Call" : "Log Call"}</button>
                <button className={actionStyle} onClick={() => setDialog("email")}><Mail className="size-4" />{isDeal ? "Email" : "Send Email"}</button>
                <button className={actionStyle} onClick={() => setDialog("meeting")}><CalendarDays className="size-4" />{isDeal ? "Meeting" : "Schedule"}</button>
              </> : <button className={actionStyle} onClick={() => onLog()}><SquarePen className="size-4" />Log activity</button>}
              <button className="icon-btn ml-auto" aria-expanded={filters} aria-label="Search and filter activities" onClick={() => setFilters(!filters)}><SlidersHorizontal className="size-4" /></button>
            </div>
            {filters && <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-36 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted" /><input type="search" aria-label="Search activities" placeholder="Search activities" className="input pl-9" value={search} onChange={e => setSearch(e.target.value)} /></label>
              <select className="select w-auto" aria-label="Activity owner" value={owner} onChange={e => setOwner(e.target.value)}>
                <option value="">All owners</option><option value="unassigned">Unassigned</option>
                {[...owners].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <select className="select w-auto" aria-label="Activity date" value={period} onChange={e => setPeriod(e.target.value)}>
                <option value="">All dates</option><ApiOptions group="meetingDate" />
              </select>
            </div>}
            </>}
            {emailTab && account && availableDrafts.length > 0 && <details className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
              <summary className="cursor-pointer font-semibold">Other mailbox drafts ({availableDrafts.length})</summary>
              <p className="my-2 text-muted">Open a draft and save it to associate it with {account?.name}.</p>
              {availableDrafts.map(item => <button key={item.id} type="button" className="block w-full border-t border-line py-2 text-left hover:text-blue-700"
                onClick={() => { setDraft(item); setDialog("email"); }}>
                <strong>{item.subject}</strong> ? {item.address}
              </button>)}
            </details>}
            {error && <p role="alert" className="text-sm text-clay">{error} <button className="underline" onClick={onRefresh}>Retry</button></p>}
            {previousNotes.length > 0 && <details open className="rounded-xl border border-line bg-surface p-4 text-sm">
              <summary className="cursor-pointer font-semibold">Relationship notes ({previousNotes.length})</summary>
              {previousNotes.map((text, index) => <p key={index} className="mt-3 whitespace-pre-wrap border-t border-line pt-3">{text}</p>)}
            </details>}
            {!visible.length && !previousNotes.length && !error && <p className="text-sm text-muted">{now ? meetingTab ? "No matching meetings." : callTab ? "No matching calls." : noteTab ? "No matching notes." : emailTab ? "No matching emails." : "No matching activities." : "Loading activities..."}</p>}
            <Timeline groupTasks={taskTab} now={now} events={recentOnly ? visible.slice(0, 5) : visible} compact={workspace} collapsed={collapsed} scrollAfterTwo={filteredTab} groupByCreation={tab === "All activities"} />
          </>}
      </div>
      {dialog === "email" && <ComposeMail draft={draft} companyId={orderWorkspace ? undefined : account?.id} recipient={deal?.email ?? contact?.email ?? (scope.emails.size === 1 ? scope.emails.values().next().value : undefined)} onClose={() => { setDraft(undefined); setDialog(undefined); }} onSaved={refresh} />}
      {dialog === "meeting" && <MeetingForm record={record} onClose={() => setDialog(undefined)} onSaved={refresh} />}
    </section>
  );
}
