"use client";
import { RelatedHeading, RelatedQuote } from "@/components/ui/related-heading";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { deleteTask } from "@/lib/api";
import { hasAdminAccess } from "@herbal/types";

import { ApiOptions } from "@/components/ui/api-options";
import { RecordList } from "@/components/ui/record-list";
import { useEffect, useState } from "react";
import Link from "next/link";
import { DealActions } from "@/components/deals/deal-actions";
import { ArrowLeft, CalendarDays, ChevronDown, Ellipsis, FileText, Handshake, Mail, PanelRight, Pencil, Phone, Plus, StickyNote, ClipboardCheck, Trophy } from "lucide-react";
import type { CrmTask, Lead, LeadStage, SalesActivityKind } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { AllActivities } from "@/components/activity/all-activities";
import { TaskDrawer } from "@/components/tasks/task-drawer";
import { TaskDue } from "@/components/tasks/task-badges";
import { useQuotes, quotesPath } from "@/components/quotes/quotes";
import { useToast } from "@/components/ui/toast";
import { changeTaskStatus, getDeal, listTasks, moveDeal } from "@/lib/api";
import { dealFormStages, dealTimelineRecords, dealStage, dealTypeLabels } from "@/lib/deals";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { CollapsibleRecords, CompanyRecords } from "@/components/accounts/company-records";
import { DealRelatedRecords, primaryDealCompany, useDealDirectory } from "./deal-overview";
import { ComposeMail } from "@/components/activity/compose-mail";
import { MeetingForm } from "@/components/activity/meeting-form";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { RelatedPayments } from "@/components/accounts/related-payments";
import { RecordSamples } from "@/components/products/record-samples";
import { DealRecordDrawer } from "./deal-record-drawer";
import { useRouter } from "next/navigation";

const action = "inline-flex items-center justify-center gap-2 rounded-lg border border-blue-800 px-4 py-2.5 text-sm font-medium text-blue-900 hover:bg-blue-50";
const shortcuts = [
  ["note", "Note", StickyNote], ["email", "Email", Mail], ["call-connected", "Call", Phone],
  ["task", "Task", ClipboardCheck], ["meeting", "Meet", CalendarDays], ["more", "More", Ellipsis],
] as const;
const normalize = (name?: string) => name?.trim().toLowerCase() ?? "";

export function DealWorkspace({ id }: { id: string }) {
  const { state, user, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [record, setRecord] = useState<Lead>();
  const [error, setError] = useState("");
  const router = useRouter();
  const [moving, setMoving] = useState(false);
  const [tasks, setTasks] = useState<CrmTask[]>();
  const [taskError, setTaskError] = useState("");
  const [editingTask, setEditingTask] = useState<CrmTask>();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const [dialog, setDialog] = useState<"email" | "meeting">();
  const [revision, setRevision] = useState(0);
  const [more, setMore] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [attachments, setAttachments] = useState(false);
  const [sampleLink, setSampleLink] = useState(false);
  const { directory, onCompany, onCompanyDeleted } = useDealDirectory();
  const [now] = useState(() => new Date());
  const { data, error: quoteError, removeFromList } = useQuotes();

  useEffect(() => {
    let active = true;
    getDeal(id).then(row => { if (active) setRecord(row); })
      .catch(cause => { if (active) setError(cause.message); });
    listTasks({ kind: "deal", id }).then(rows => { if (active) setTasks(rows); })
      .catch(cause => { if (active) setTaskError(cause.message); });
    return () => { active = false; };
  }, [id]);


  async function move(stage: LeadStage) {
    if (moving || (record && stage === record.stage)) return;
    setMoving(true);
    try {
      setRecord(await moveDeal(id, stage));
      void reloadWorkspace();
      toast({ title: stage === "won" ? "Deal marked won" : "Stage updated", tone: "success" });
    } catch (cause) {
      toast({ title: "Could not update stage", description: cause instanceof Error ? cause.message : undefined, tone: "error" });
    } finally { setMoving(false); }
  }

  async function toggle(task: CrmTask) {
    if (busy) return;
    setBusy(task.id);
    try {
      const saved = await changeTaskStatus(task.id, task.status === "done" ? "todo" : "done");
      setTasks(items => items?.map(item => item.id === saved.id ? saved : item));
    } catch (cause) {
      toast({ title: "Could not update task", description: cause instanceof Error ? cause.message : undefined, tone: "error" });
    } finally { setBusy(undefined); }
  }

  if (error) return <p role="alert">{error} <Link href="/deals" className="underline">Back to Deals</Link></p>;
  if (!record) return <p role="status">Loading deal...</p>;

  const companyId = primaryDealCompany(record, directory)?.id;
  const won = record.stage === "won";
  const lost = record.stage === "lost";
  const probability = won ? 100 : lost ? 0 : record.probability;
  const closeAt = record.actualCloseAt ?? record.expectedCloseAt;
  const age = Math.max(0, Math.floor(((record.actualCloseAt ? Date.parse(record.actualCloseAt) : now.getTime()) - Date.parse(record.createdAt)) / 86400000));
  const owner = record.ownerName || state.insights.team.find(person => person.id === record.ownerId)?.name || "Unassigned";
  const person = record.details?.deal?.contactName;
  const contacts = state.customers.filter(row => record.details?.linkedContactIds?.includes(row.id) ||
    (!record.details?.linkedContactIds?.length && person && normalize(row.name) === normalize(person) && normalize(row.company) === normalize(record.company)));
  const primary = contacts.length === 1 && (!person || normalize(contacts[0].name) === normalize(person)) ? contacts[0] : undefined;
  const linkedCompanies = directory?.filter(row => record.details?.linkedCompanyIds?.includes(row.id)) ?? [];
  const sampleCompany = directory?.find(row => row.id === companyId) ?? (linkedCompanies.length === 1 ? linkedCompanies[0] : undefined);
  const companyContacts = sampleCompany ? state.customers.filter(row => row.contactDetails?.linkedCompanyIds?.length
    ? row.contactDetails.linkedCompanyIds.includes(sampleCompany.id)
    : normalize(row.company) === normalize(sampleCompany.name)) : [];
  const sampleContacts = contacts.length ? contacts : companyContacts;
  const requestCompany = sampleContacts.every(row => companyContacts.includes(row)) ? sampleCompany : undefined;
  const namedContacts = sampleContacts.filter(row => person && normalize(row.name) === normalize(person));
  const email = primary?.email || record.email || "";
  const quotes = data?.rows.filter(quote => quote.dealId === id);
  const customerIds = new Set(record.details?.linkedContactIds);
  if (primary) customerIds.add(primary.id);
  const linkedOrders = state.orders.filter(order => customerIds.has(order.customerId));
  const refreshActivity = () => { setDialog(undefined); setRevision(value => value + 1); };
  const scope = {
    dealDetails: record.details,
    deal: { kind: "deal" as const, id, name: record.name, email, createdAt: record.createdAt },
    records: new Set([`deal:${id}`, ...dealTimelineRecords(record)]), emails: new Set(email ? [normalize(email)] : []),
    quotes, quoteError, quickKind, closeQuickAction: () => setQuickKind(undefined),
  };
  return (
    <div className="deal-workspace record-details">
      <div className={cn("company-overview grid min-w-0 grid-cols-1 items-start gap-4", sidebar
        ? "lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2.25fr)_minmax(14rem,1.1fr)]"
        : "lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3.35fr)]")}>
        <div role="region" aria-label="Deal information" tabIndex={0} className="deal-summary scroll-thin min-w-0 space-y-4 [overflow-wrap:anywhere]">
          <section className="card">
            <div className="flex items-center justify-between rounded-t-[15px] border-b border-line bg-mint px-4 py-3 text-sm text-forest">
              <Link href="/deals" className="inline-flex items-center gap-2 font-semibold hover:underline"><ArrowLeft className="size-4" /> Deals</Link>
              <button type="button" className="inline-flex items-center gap-1" aria-expanded={more} onClick={() => setMore(!more)}>Actions <ChevronDown className="size-4" /></button>
            </div>
            <div className="space-y-2 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="flex min-w-0 flex-1 items-center gap-2 text-lg font-semibold text-forest"><Handshake className="size-8 shrink-0 rounded-full bg-forest p-2 text-white" />{record.name}</h1>
                <DealActions deal={record} disabled={moving} onEdited={setRecord} onDeleted={() => router.replace("/deals")} />
              </div>
              <p><span className="text-muted">Amount: </span>{currency(record.value)}</p>
              <p><span className="text-muted">Close Date: </span><CalendarDays className="inline size-3.5" /> {formatDate(closeAt)}</p>
              <p><span className="text-muted">Pipeline: </span><span className="rounded-md bg-paper-deep px-2 py-0.5 text-xs">Sales Pipeline</span></p>
              <label className="flex flex-wrap items-center gap-2 text-muted">Deal Stage:
                <select className="max-w-full rounded-md bg-forest px-2 py-1 text-xs font-semibold text-white" disabled={moving}
                  value={dealFormStages.some(step => step.id === record.stage) ? record.stage : dealStage(record.stage)}
                  onChange={event => void move(event.target.value as LeadStage)}>
                  <ApiOptions group="dealFormStages" className="bg-surface text-ink" />
                </select>
              </label>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(2.35rem,1fr))] gap-y-3 px-2 pb-4">
              {shortcuts.map(([kind, title, Icon]) => <button type="button" key={kind} className="flex flex-col items-center gap-1 text-xs hover:text-blue-800"
                onClick={() => {
                  if (kind === "more") setMore(!more);
                  else if (kind === "task") setCreating(true);
                  else if (kind === "email" || kind === "meeting") setDialog(kind);
                  else { setAttachments(false); setQuickKind(kind); }
                }}>
                <Icon className="size-9 rounded-full border border-line p-2.5 hover:bg-paper" />{title}
              </button>)}
            </div>
            {more && <div className="flex flex-wrap gap-2 border-t border-line p-3">
          <Link href={{ pathname: quotesPath + "/new", query: { dealId: id } }} className={action}><FileText className="size-4" />Quote</Link>
          {!won && !lost && <button type="button" disabled={moving} className="btn-secondary text-clay" onClick={() => void move("lost")}>Mark Lost</button>}
          <button className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-70" disabled={moving || won} onClick={() => void move("won")}>
            <Trophy className="size-4" />{won ? "Won" : "Mark Won"}
          </button>
            </div>}
          </section>
          <details open className="card">
            <summary className="cursor-pointer p-5 font-semibold">About this deal</summary>
            <dl className="space-y-5 px-5 pb-5 text-sm [&_dt]:mb-1 [&_dt]:text-sm [&_dt]:text-muted">
              <div><dt>Deal owner</dt><dd>{owner}</dd></div>
              {record.details?.deal?.priority && <div><dt>Priority</dt><dd>{record.details.deal.priority}</dd></div>}
              {record.details?.lineItems?.length ? <div><dt>Line items</dt><dd>
                <RecordList label="Line items">{record.details.lineItems.map(item => <li key={item.productId}>{item.name} &times; {item.quantity}</li>)}</RecordList>
              </dd></div> : record.details?.requestedItem && <div><dt>Line item</dt><dd>{record.details.requestedItem} &times; {record.details.requestedQuantity}</dd></div>}
              <div><dt>Deal type</dt><dd>{record.details?.deal?.type ? dealTypeLabels[record.details.deal.type] : "Unavailable"}</dd></div>
              <div><dt>Probability</dt><dd>{probability == null ? "Unavailable" : probability + "%"}</dd></div>
              <div><dt>Deal age</dt><dd>{age} days</dd></div>
              <div><dt className="text-xs text-muted">Company</dt><dd>{companyId && record.company ? <Link className="text-blue-900 hover:underline" href={`/accounts/${companyId}`}>{record.company}</Link> : record.company || "—"}</dd></div>
              <div><dt className="text-xs text-muted">Primary contact</dt><dd>{primary ? <Link className="text-blue-900 hover:underline" href={`/customers/${primary.id}`}>{primary.name}</Link> : person || "—"}</dd></div>
              <div><dt className="text-xs text-muted">Pipeline</dt><dd>Sales Pipeline</dd></div>
              {record.details?.deal?.nextStep && <div><dt className="text-xs text-muted">Next step</dt><dd>{record.details.deal.nextStep}</dd></div>}
              {record.notes && <div><dt className="text-xs text-muted">Description</dt><dd className="whitespace-pre-wrap">{record.notes}</dd></div>}
            </dl>
          </details>
        </div>
        <div className="scroll-thin min-w-0">
          <button type="button" className="float-right ml-2 hidden size-8 items-center justify-center rounded-full border border-line bg-surface lg:flex"
            aria-label="Toggle related records" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><PanelRight className="size-4" /></button>
          {attachments ? <section className="card space-y-4 p-4">
            <button className="btn-secondary" onClick={() => setAttachments(false)}>Back to activities</button>
            <DocumentsWorkspace scope={{ kind: "deal", id, name: record.name }} />
          </section> : <AllActivities key={revision + ":" + record.stage + ":" + (tasks?.map(t => t.updatedAt).join() ?? "")} company={scope} />}
        </div>
        <aside aria-label="Related deal records" tabIndex={0} className={cn("scroll-thin min-w-0 space-y-4", !sidebar && "lg:hidden")}>
          <CollapsibleRecords.Provider value="deal">
            <DealRelatedRecords onCompanyDeleted={onCompanyDeleted} onCompany={onCompany} record={record} source="deal" directory={directory} onChange={setRecord} />
            <RecordSamples contacts={sampleContacts} companyId={requestCompany?.id}
              deal={{ companyName: requestCompany?.name, contactId: namedContacts.length === 1 ? namedContacts[0].id : undefined,
                linkRecord: () => setSampleLink(true) }} />
            {sampleLink && <DealRecordDrawer kind="contact" record={record} directory={directory} company={sampleCompany}
              linked={new Set(record.details?.linkedContactIds)}
              onCompany={onCompany} onChange={setRecord} close={() => setSampleLink(false)} />}
            <RelatedPayments orders={linkedOrders} />
            <section className="card flex flex-wrap items-center justify-between gap-2 p-4">
              <button type="button" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold" aria-expanded={attachments}
                onClick={() => setAttachments(!attachments)}>
                <ChevronDown className={cn("size-4", !attachments && "-rotate-90")} /> Attachments
              </button>
              <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-forest" aria-label="Add attachment"
                onClick={() => setAttachments(true)}>
                Add <ChevronDown className="size-4" />
              </button>
            </section>
            <CompanyRecords kind="quotes" rows={quotes ?? []} fields={quote => [quote.number, quote.title, quote.status]}
              emptyText={quoteError || (!quotes ? "Loading quotes..." : "No linked quotes.")}
              addAction={<Link href={{ pathname: quotesPath + "/new", query: { dealId: id } }} aria-label="Add deal quote"
                className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"><Plus className="size-4" /> Add</Link>}>
              {quote => <>
                <RelatedQuote quote={quote} onDeleted={removeFromList} />
                <p className="text-muted">{quote.status}</p>
              </>}
            </CompanyRecords>
            <CompanyRecords kind="tasks" rows={tasks ?? []} fields={task => [task.title, task.status]}
              emptyText={taskError || (tasks ? "No tasks yet." : "Loading tasks...")}
              addAction={<button type="button" disabled={!user} aria-label="Add deal task" onClick={() => setCreating(true)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"><Plus className="size-4" /> Add</button>}>
              {task => (
                <RelatedHeading actions={hasAdminAccess(user?.role) && <>
                  <button type="button" className="icon-btn size-8" title="Edit task" aria-label={"Edit " + task.title} onClick={() => setEditingTask(task)}><Pencil className="size-3.5" /></button>
                  <RecordRowActions title={task.title} deleteLabel="Delete task" deleteDescription="This permanently deletes the task." onDelete={async () => {
                    await deleteTask(task.id);
                    setTasks(rows => rows?.filter(row => row.id !== task.id));
                    void reloadWorkspace();
                  }} />
                </>}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input className="mt-1 size-4 shrink-0 accent-blue-900" type="checkbox" checked={task.status === "done"} disabled={!!busy} onChange={() => void toggle(task)} />
                  <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                    <span className={cn("block font-medium", task.status === "done" && "text-muted line-through")}>{task.title}</span>
                    {task.status !== "done" && <span className="block text-xs"><TaskDue task={task} now={now} /></span>}
                  </span>
                </label>
                </RelatedHeading>
              )}
            </CompanyRecords>
          </CollapsibleRecords.Provider>
        </aside>
      </div>
      {dialog === "email" && <ComposeMail recipient={email} onClose={() => setDialog(undefined)} onSaved={refreshActivity} />}
      {dialog === "meeting" && <MeetingForm record={scope.deal} onClose={() => setDialog(undefined)} onSaved={refreshActivity} />}
      {editingTask && user && <TaskDrawer task={editingTask} user={user} onClose={() => setEditingTask(undefined)} onSaved={saved => {
        setTasks(rows => rows?.flatMap(row => row.id !== saved.id ? [row] : saved.link?.kind === "deal" && saved.link.id === id ? [saved] : []));
        setEditingTask(undefined);
      }} />}
      {creating && user && <TaskDrawer user={user} dealId={id} onClose={() => setCreating(false)} onSaved={task => {
        if (task.link?.kind === "deal" && task.link.id === id) setTasks(current => [task, ...(current ?? [])]);
        setCreating(false);
      }} />}
    </div>
  );
}
