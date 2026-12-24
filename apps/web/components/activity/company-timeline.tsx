"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DealProducts } from "@/components/deals/deal-products";
import { Briefcase, CalendarDays, CirclePlay, ClipboardCheck, Clock, Mail, Phone, Search, SlidersHorizontal, SquarePen, Trophy, Video } from "lucide-react";
import { quoteMoney, quoteTotals, quotesPath } from "@/components/quotes/quotes";
import { brand } from "@herbal/config";
import { currency } from "@herbal/shared";
import type { CallDetails, CrmTask, DocumentLink, MeetingDetails, SalesActivityKind } from "@herbal/types";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { TaskStatusBadge } from "@/components/tasks/task-badges";
import { listDocuments } from "@/lib/api";
import { dealStageLabel } from "@/lib/deals";
import { sampleNumber } from "@/lib/sample-requests";
import { cn } from "@/lib/utils";
import type { RecordScope } from "./all-activities";
import { ComposeMail } from "./compose-mail";
import { MeetingForm } from "./meeting-form";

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
  id: string;
  type: keyof typeof styles;
  subject: string;
  detail?: string;
  ownerName: string;
  ownerId?: string | null;
  date: string;
  dateOnly: boolean;
  relatedName?: string;
  mailStatus?: string;
  task?: CrmTask;
  recordingUrl?: string;
  meeting?: MeetingDetails;
  call?: CallDetails;
  href?: string;
}

const day = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, dateStyle: "medium" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, timeStyle: "short" });
const actionStyle = "inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900 hover:bg-blue-100";
const safeUrl = (url?: string) => url && /^https?:\/\//i.test(url) ? url : undefined;

const month = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, month: "long", year: "numeric" });

function Timeline({ events, compact = false, collapsed = false }: { events: TimelineRow[]; compact?: boolean; collapsed?: boolean }) {
  return (
    <ol className={compact ? "space-y-3" : "relative space-y-4 before:absolute before:inset-y-3 before:left-4 before:w-px before:bg-line"}>
      {events.map((row, index) => {
        const [Icon, color] = styles[row.type];
        const recording = safeUrl(row.recordingUrl);
        const join = safeUrl(row.meeting?.joinUrl);
        const duration = row.meeting?.durationMinutes ?? (row.call?.durationSeconds ? Math.ceil(row.call.durationSeconds / 60) : undefined);
        const stamp = Date.parse(row.date);
        const href = row.href ?? (row.type === "created" ? undefined : `/activity/all?activity=${encodeURIComponent(row.id)}`);
        return (
          <li key={row.id} className={compact ? "" : "relative flex items-start gap-2"}>
            {compact && (!index || month.format(stamp) !== month.format(Date.parse(events[index - 1].date))) && <h2 className="mb-3 mt-5 text-base font-medium">{month.format(stamp)}</h2>}
            {!compact && <span className={cn("mt-1 grid size-8 shrink-0 place-items-center rounded-full", color)}><Icon aria-hidden="true" className="size-4" /></span>}
            <article className="min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="font-semibold text-ink">
                  {href ? <Link href={href} className="hover:underline">{row.subject}</Link> : row.subject}
                  {duration ? ` · ${duration} min` : null}
                </h3>
                <time className="text-xs text-muted" dateTime={row.date}>{day.format(stamp)}{!row.dateOnly && ` · ${clock.format(stamp)}`}</time>
              </div>
              {!collapsed && <>
              {row.detail && <p className="mt-1 whitespace-pre-wrap leading-relaxed text-muted">{row.detail}</p>}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {row.task && <TaskStatusBadge status={row.task.status} />}
                {row.mailStatus && <span>{row.mailStatus}</span>}
                {row.meeting?.attendeeCount && <span>{row.meeting.attendeeCount} attendees</span>}
                {row.call && <span className="capitalize">{row.call.direction} · {row.call.outcome.replaceAll("-", " ")}</span>}
                {row.ownerName}
              </div>
              {recording && <a className={cn(actionStyle, "mt-2")} href={recording} target="_blank" rel="noopener noreferrer"><CirclePlay className="size-4" />Play recording</a>}
              {join && <a className={cn(actionStyle, "mt-2")} href={join} target="_blank" rel="noopener noreferrer">Join meeting</a>}
              </>}
            </article>
          </li>
        );
      })}
    </ol>
  );
}

function CompanySummary({ scope, now }: { scope: RecordScope; now?: string }) {
  const account = scope.account!;
  const deals = scope.deals ?? [];
  const wins = deals.filter(row => row.stage === "won").sort((a,b) =>
    (b.actualCloseAt ?? b.createdAt).localeCompare(a.actualCloseAt ?? a.createdAt)).slice(0, 5);
  const risks = deals.filter(row => row.stage === "lost" ||
    (row.stage !== "won" && now && day.format(new Date(row.expectedCloseAt)) !== day.format(new Date(now)) && Date.parse(row.expectedCloseAt) < Date.parse(now)));
  const location = [account.billingAddress?.city ?? account.site, account.billingAddress?.state, account.billingAddress?.country].filter(Boolean).join(", ");
  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <section>
        <h2 className="mb-1 text-base font-semibold">About</h2>
        <p className="text-muted">{account.name}{account.industry && ` operates in ${account.industry}`}{location && ` · ${location}`}</p>
        <p className="text-muted">{[account.employees != null && `${account.employees} employees`, account.ownerName && `Owner: ${account.ownerName}`, account.website].filter(Boolean).join(" · ")}</p>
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

export function CompanyTimeline({ scope, rows, now, owners, error, onRefresh, onLog }: {
  scope: RecordScope; rows: TimelineRow[]; now?: string; owners: Map<string, string>;
  error: string; onRefresh: () => void; onLog: (kind?: SalesActivityKind) => void;
}) {
  const { account, contact, deal, deals = [], contacts = [] } = scope;
  const record: DocumentLink = account ? { kind: "company", id: account.id, name: account.name }
    : contact ? { kind: "contact", id: contact.id, name: contact.name } : deal!;
  const isDeal = deal?.kind === "deal";
  const workspace = isDeal || Boolean(account || contact);
  const quotes = scope.quotes ?? [];
  const products = quotes.flatMap(quote => quote.lines
    .filter(line => line.product.trim() || line.productId || Number(line.unitPrice))
    .map(line => ({ line, quote })));
  const sample = scope.sample;
  const salesOrder = scope.salesOrder;
  const orderWorkspace = Boolean(sample || salesOrder);
  const [collapsed, setCollapsed] = useState(false);
  const [activityType, setActivityType] = useState("");
  const [tab, setTab] = useState(sample || workspace ? "All activities" : "Timeline");
  const [fileCount, setFileCount] = useState<number>();
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<"email" | "meeting">();
  const [filters, setFilters] = useState(Boolean(sample));
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("");
  const [period, setPeriod] = useState("");
  useEffect(() => {
    if (orderWorkspace) return;
    let active = true;
    listDocuments(new URLSearchParams({ recordKind: record.kind, recordId: record.id, template: "false" }))
      .then(result => { if (active) setFileCount(result.total); })
      .catch(() => { if (active) setFileCount(undefined); });
    return () => { active = false; };
  }, [record.kind, record.id, version, orderWorkspace]);

  const sections = account ? ["Overview", "Activities", "Contacts", "Deals", "Files"]
    : isDeal ? ["Activities", "Products", "Quotes", "Files"] : ["Activities", "Deals", "Files"];
  const tabs = sample || workspace ? ["All activities", "Notes", "Emails", "Calls", "Tasks", "Meetings"]
    : ["Timeline", "Emails", "Calls", "Meetings", "Notes", "Files"];
  const types: Record<string, string> = { Emails: "email", Calls: "call", Meetings: "meeting", Notes: "note", Tasks: "task" };
  const counts: Record<string, number | undefined> = { Products: scope.quotes && products.length, Quotes: scope.quotes?.length, Contacts: contacts.length, Deals: deals.length, Files: fileCount };
  for (const [label, type] of Object.entries(types)) counts[label] = now ? rows.filter(row => row.type === type).length : undefined;

  const events: TimelineRow[] = rows.filter(row => !types[tab] || row.type === types[tab]);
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
      date: item.actualCloseAt ?? item.createdAt, dateOnly: false, ownerName: item.ownerName ?? "", ownerId: item.ownerId,
      detail: `${dealStageLabel(item.stage)} · ${currency(item.value)}`,
    });
  }
  const query = search.trim().toLowerCase();
  const current = Date.parse(now ?? "");
  const visible = events.filter(row => {
    const stamp = Date.parse(row.date);
    if (!Number.isFinite(stamp)) return false;
    if (workspace && activityType && row.type !== activityType) return false;
    if (period === "today" && (!now || day.format(stamp) !== day.format(current))) return false;
    if (period === "past" && stamp > current) return false;
    if (period === "future" && stamp <= current) return false;
    return (!owner || (row.ownerId || "unassigned") === owner) &&
      (!query || [row.subject, row.detail, row.ownerName, row.relatedName].some(value => value?.toLowerCase().includes(query)));
  }).sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  const refresh = () => { setDialog(undefined); onRefresh(); };
  return (
    <section className={workspace ? "deal-feed min-w-0" : "card min-w-0 overflow-hidden"} aria-label={`${record.name} details`}>
      {workspace && !orderWorkspace && <div className="mb-3 flex overflow-hidden rounded-t-lg border border-line bg-surface">
        {sections.map(name => {
          const active = name === "Activities" ? tabs.includes(tab) : tab === name;
          return <button type="button" key={name} aria-pressed={active} className={cn("min-w-0 flex-1 border-r border-line py-3 text-xs last:border-0 xl:text-sm", active ? "font-semibold" : "bg-paper text-muted")}
            onClick={() => { setTab(name === "Activities" ? "All activities" : name); setActivityType(""); }}>{name}</button>;
        })}
      </div>}
      {(!workspace || tabs.includes(tab)) && <nav className="flex flex-wrap border-b border-line px-1" aria-label="Record details">
        {tabs.map(label => (
          <button key={label} type="button" aria-pressed={tab === label}
            onClick={() => { setTab(label); setActivityType(""); setFilters(Boolean(sample)); setSearch(""); setOwner(""); setPeriod(""); }}
            className={cn("flex items-center gap-1.5 border-b-2 px-3 py-4 text-sm font-medium hover:text-blue-800",
              tab === label ? (sample || workspace ? "border-orange-600 text-ink" : "border-blue-800 text-blue-900") : "border-transparent text-muted")}>
            {label}
            {!workspace && counts[label] != null && (deal && !isDeal ? <span className="rounded-full bg-paper-deep px-2 py-0.5 text-xs text-ink-soft">{counts[label]}</span> : ` (${counts[label]})`)}
          </button>
        ))}
      </nav>}
      <div key={tab} className={cn("min-w-0 space-y-4 [overflow-wrap:anywhere]", workspace ? "px-2 py-4" : "p-4 sm:p-5")}>
        {tab === "Overview" ? <CompanySummary scope={scope} now={now} /> :
          tab === "Files" ? <DocumentsWorkspace scope={record} onChange={() => setVersion(n => n + 1)} /> :
          tab === "Products" || tab === "Quotes" ? <>
            {scope.quoteError ? <p role="alert" className="text-sm text-clay">{scope.quoteError}</p> :
              !scope.quotes ? <p role="status">Loading quotes...</p> : <>
                {tab === "Products" ? <DealProducts products={products} /> : quotes.map(quote => (
                  <Link key={quote.id} href={quotesPath + "/" + quote.id} className="block rounded-xl border border-line p-4 text-sm hover:bg-paper">
                    <strong>{quote.number} - {quote.title}</strong>
                    <p className="text-muted">{quote.status} - {quoteMoney(quoteTotals(quote.lines).total, quote.currency)}</p>
                  </Link>
                ))}
                {!counts[tab] && <p className="text-sm text-muted">{tab === "Products" ? "Add products to a quote and save it for this deal to see them here." : "No quotes for this deal yet."}</p>}
                {(tab === "Quotes" || !products.length) && <Link href={quotesPath + "/new?dealId=" + encodeURIComponent(record.id)} className={actionStyle}>Create quote</Link>}
              </>}
          </> : tab === "Contacts" ? <>
            {!contacts.length && <p className="text-sm text-muted">No associated contacts.</p>}
            {contacts.map(person => <Link key={person.id} href={`/customers/${person.id}`} className="block rounded-xl border border-line p-4 text-sm hover:bg-paper">
              <strong>{person.name}</strong><p className="text-muted">{[person.contactDetails?.title, person.email, person.phone].filter(Boolean).join(" · ")}</p>
            </Link>)}
          </> : tab === "Deals" ? <>
            {!deals.length && <p className="text-sm text-muted">No associated deals.</p>}
            {deals.map(item => <Link key={item.id} href={item.href} className="block rounded-xl border border-line p-4 text-sm hover:bg-paper">
              <strong>{item.name}</strong><p className="text-muted">{dealStageLabel(item.stage)} · {currency(item.value)}</p>
            </Link>)}
          </> : <>
            {workspace ? <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="relative w-full max-w-60">
                  <input type="search" className="input rounded-full pr-9 text-sm" aria-label="Search activities" placeholder="Search activities" value={search} onChange={e => setSearch(e.target.value)} />
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                </label>
                <button type="button" className="text-sm font-semibold" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? "Expand all +" : "Collapse all ▾"}</button>
              </div>
              <div className="flex flex-wrap gap-3 text-sm font-semibold">
                {tab === "All activities" && <select aria-label="Activity" className="max-w-full bg-transparent" value={activityType} onChange={e => setActivityType(e.target.value)}>
                  <option value="">Activity</option>
                  {Object.entries(types).map(([name, value]) => <option key={value} value={value}>{name}</option>)}
                  {orderWorkspace ? <option value="created">{sample ? "Sample events" : "Order events"}</option> : <>
                    {isDeal && <option value="created">Created</option>}<option value="deal">{isDeal ? "Quotes" : "Deals"}</option>
                  </>}
                  {!orderWorkspace && !isDeal && <option value="won">Won deals</option>}
                </select>}
                <select aria-label="Activity date" className="max-w-full bg-transparent" value={period} onChange={e => setPeriod(e.target.value)}>
                  <option value="">Activity date</option><option value="today">Today</option><option value="past">Past</option><option value="future">Upcoming</option>
                </select>
                <select aria-label="Activity assigned to" className="max-w-full bg-transparent" value={owner} onChange={e => setOwner(e.target.value)}>
                  <option value="">Activity assigned to</option><option value="unassigned">Unassigned</option>
                  {[...owners].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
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
                <option value="">All dates</option><option value="today">Today</option><option value="future">Upcoming</option><option value="past">Past</option>
              </select>
            </div>}
            </>}
            {error && <p role="alert" className="text-sm text-clay">{error} <button className="underline" onClick={onRefresh}>Retry</button></p>}
            {!visible.length && !error && <p className="text-sm text-muted">{now ? "No matching activities." : "Loading activities..."}</p>}
            <Timeline events={visible} compact={workspace} collapsed={collapsed} />
          </>}
      </div>
      {dialog === "email" && <ComposeMail recipient={deal?.email} onClose={() => setDialog(undefined)} onSaved={refresh} />}
      {dialog === "meeting" && deal && <MeetingForm record={deal} onClose={() => setDialog(undefined)} onSaved={refresh} />}
    </section>
  );
}
