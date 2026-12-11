"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { ArrowUpRight, CalendarDays, CheckCircle2, Download, LayoutGrid, MapPin, Pencil, Phone, Plus, Target, TrendingUp, Trash2, Upload, Users, X } from "lucide-react";
import { currency, formatDate, leadStageLabels } from "@herbal/shared";
import type { Lead, LeadStage } from "@herbal/types";
import { LeadPreview } from "@/components/leads/lead-preview";
import { AddLeadModal } from "@/components/leads/add-lead-modal";
import { LeadPipeline } from "@/components/leads/lead-pipeline";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { StatusBadge } from "@/components/ui/status-badge";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";
import { cn, downloadCsv } from "@/lib/utils";

const stages = Object.entries(leadStageLabels) as [LeadStage, string][];
const leadTabs: { id: LeadStage | "all"; label: string }[] = [
  { id: "all", label: "All" },
  ...stages.map(([id, label]) => ({ id, label })),
];
const count = new Intl.NumberFormat("en-IN");
const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });
const oneWeek = 7 * 86_400_000;
const spreadsheetText = (value?: string | null) =>
  value && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;

export default function LeadsPage() {
  return <Suspense fallback={<PageHeader eyebrow="Sales / CRM" title="All Leads" />}><LeadsWorkspace /></Suspense>;
}

function LeadsWorkspace() {
  const params = useSearchParams();
  return params.get("view") === "pipeline" ? <LeadPipeline /> : <LeadsList />;
}

function LeadsList() {
  const params = useSearchParams();
  const requestedSource = params.get("source");
  const { state, user, hydrated, error, deleteLead } = useCrm();
  const { toast } = useToast();
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>();
  const [stage, setStage] = useState<LeadStage | "all">("all");
  const [owner, setOwner] = useState("all");
  const [preview, setPreview] = useState<Lead>();
  const [editing, setEditing] = useState<Lead>();
  const [deleteTarget, setDeleteTarget] = useState<Lead>();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const pending = useRef(false);
  const source = sourceFilter ?? (requestedSource && Object.hasOwn(leadSourceLabels, requestedSource) ? requestedSource : "all");
  const isAdmin = user?.role === "admin";
  const team = new Map(state.insights.team.map((member) => [member.id, member.name]));
  if (user) team.set(user.id, user.name);
  for (const { ownerId, ownerName } of state.leads) {
    if (ownerId && ownerName && !team.has(ownerId)) team.set(ownerId, ownerName);
  }

  const term = query.trim().toLowerCase();
  const filtered = state.leads.filter((lead) => (source === "all" || source === lead.source)
    && (owner === "all" || owner === lead.ownerId) && (stage === "all" || stage === lead.stage)
    && (!term || [lead.name, lead.details?.title, lead.details?.requestedItem, lead.company, lead.email, lead.phone, lead.city, ...lead.tags]
      .some((value) => value?.toLowerCase().includes(term))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const pagination = usePagination(filtered, JSON.stringify([term, source, owner, stage]));

  const stageCounts = new Map<LeadStage, number>();
  let newThisWeek = 0;
  let pipelineValue = 0;
  for (const lead of state.leads) {
    stageCounts.set(lead.stage, (stageCounts.get(lead.stage) ?? 0) + 1);
    if (Date.parse(lead.createdAt) >= now - oneWeek && Date.parse(lead.createdAt) <= now) newThisWeek++;
    if (lead.stage !== "won" && lead.stage !== "lost") pipelineValue += lead.value;
  }
  const won = stageCounts.get("won") ?? 0;
  const closed = won + (stageCounts.get("lost") ?? 0);
  const statValue = (value: number) => hydrated ? count.format(value) : "—";

  function exportLeads() {
    downloadCsv("chemical-crm-leads.csv",
      ["Name", "Company", "Email", "Phone", "City", "Source", "Stage", "Owner", "Value", "Win probability (%)", "Expected close date"],
      filtered.map((lead) => [
        spreadsheetText(lead.name), spreadsheetText(lead.company), spreadsheetText(lead.email), spreadsheetText(lead.phone),
        spreadsheetText(lead.city), leadSourceLabels[lead.source], leadStageLabels[lead.stage],
        spreadsheetText(team.get(lead.ownerId)), lead.value, lead.probability, lead.expectedCloseAt,
      ]));
  }

  async function removeLead() {
    if (!isAdmin || !deleteTarget || pending.current) return;
    pending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteLead(deleteTarget.id);
      toast({ title: "Lead deleted", description: deleteTarget.name });
      setDeleteTarget(undefined);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete the lead.");
    } finally {
      pending.current = false;
      setDeleting(false);
    }
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Sales / CRM" title="All Leads" description="Manage incoming leads and track their qualification."
      titleBadge={hydrated ? <span className="chip ml-3 align-middle font-sans text-forest ring-line">{count.format(state.leads.length)}</span> : undefined}
      actions={<>
        <Link href="/settings?tab=data&import=leads" className="btn-secondary"><Upload aria-hidden="true" className="size-4" /> Import</Link>
        <button type="button" className="btn-secondary" disabled={!hydrated || !pagination.total} onClick={exportLeads}>
          <Download aria-hidden="true" className="size-4" /> Export
        </button>
        <Link href="/leads/new" className="btn-primary"><Plus aria-hidden="true" className="size-4" /> New lead</Link>
      </>} />
    <SummaryCards className="sm:grid-cols-3 xl:grid-cols-6" stats={[
      { label: "All leads", value: statValue(state.leads.length), icon: <Users className="size-4" />, accent: "#176b8a" },
      { label: "New in last 7 days", value: statValue(newThisWeek), icon: <CalendarDays className="size-4" />, accent: "#2f7a54" },
      { label: "Contacted", value: statValue(stageCounts.get("contacted") ?? 0), icon: <Phone className="size-4" />, accent: "#3978a6" },
      { label: "Qualified", value: statValue(stageCounts.get("qualified") ?? 0), icon: <CheckCircle2 className="size-4" />, accent: "#8a6bbe" },
      { label: "Win rate", value: closed ? percent.format(won / closed) : "—", hint: "Won share of closed leads", icon: <TrendingUp className="size-4" />, accent: "#23776d" },
      { label: "Lead pipeline value", value: hydrated ? currency(pipelineValue, true) : "—", icon: <Target className="size-4" />, accent: "#a56428" },
    ]} />

    <section className="card overflow-hidden" aria-label="Lead directory">
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line px-4 sm:px-5">
        <nav aria-label="Lead quick filters" className="flex max-w-full gap-3 overflow-x-auto sm:gap-5">
          {leadTabs.map(({ id, label }) => <button type="button" key={id} aria-pressed={stage === id}
            onClick={() => setStage(id)} className={cn(
              "flex shrink-0 items-center gap-1.5 border-b-2 px-1 py-3 text-sm font-semibold transition-colors",
              stage === id ? "border-forest text-forest" : "border-transparent text-muted hover:text-ink",
            )}>
            {label}
            {hydrated && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] tabular-nums", stage === id ? "bg-mint text-forest" : "bg-paper text-muted")}>
              {count.format(id === "all" ? state.leads.length : stageCounts.get(id) ?? 0)}
            </span>}
          </button>)}
        </nav>
        <Link href={{ pathname: "/leads", query: { view: "pipeline", ...(source !== "all" ? { source } : {}) } }}
          className="my-2 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-forest hover:bg-paper">
          <LayoutGrid aria-hidden="true" className="size-4" /> Lead pipeline
        </Link>
      </div>
      <div className="border-b border-line px-4 py-4 sm:px-5">
        <SearchFilters search={query} onSearch={setQuery} label="Search leads" placeholder="Search name, email, company or item">
          <select className="select w-auto" aria-label="Lead source" value={source} onChange={(event) => setSourceFilter(event.target.value)}>
            <option value="all">All sources</option>
            {Object.entries(leadSourceLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
          <select className="select w-auto" aria-label="Lead owner" value={owner} onChange={(event) => setOwner(event.target.value)}>
            <option value="all">All owners</option>
            {[...team].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
          <select className="select w-auto" aria-label="Lead status" value={stage} onChange={(event) => setStage(event.target.value as LeadStage | "all")}>
            <option value="all">All statuses</option>
            {stages.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
          {(query || source !== "all" || owner !== "all" || stage !== "all") && <button type="button" className="btn-ghost text-xs" onClick={() => {
            setQuery(""); setSourceFilter("all"); setOwner("all"); setStage("all");
          }}><X aria-hidden="true" className="size-3.5" /> Clear</button>}
        </SearchFilters>
      </div>
      {!hydrated ? <p role="status" className="px-5 py-8 text-sm text-muted">Loading leads...</p>
        : error && !state.leads.length ? <p role="alert" className="px-5 py-8 text-sm text-clay">{error}</p>
          : !filtered.length ? <div className="p-5"><EmptyState title={state.leads.length ? "No leads match your filters" : "No leads yet"} /></div>
            : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Lead records">
              <table className="data-table min-w-[68rem]">
                <thead><tr>{["Lead name", "Email", "Phone", "Company", "Source", "Status", "Owner", "Created", ...(isAdmin ? ["Actions"] : [])]
                  .map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
                <tbody>{pagination.items.map((lead) => <tr key={lead.id} className="hover:bg-paper/50">
                  <td><div className="flex min-w-44 items-center gap-2.5">
                    <Avatar initials={lead.initials} name={lead.name} size="sm" />
                    <div>
                      <button type="button" aria-haspopup="dialog" className="text-left font-bold text-forest hover:underline" onClick={() => setPreview(lead)}>{lead.name}</button>
                      {lead.details?.title && <p className="mt-0.5 text-xs text-muted">{lead.details.title}</p>}
                    </div>
                  </div></td>
                  <td className="break-all">{lead.email || "—"}</td>
                  <td className="whitespace-nowrap">{lead.phone ? <a className="inline-flex items-center gap-1.5 hover:text-forest hover:underline"
                    href={`tel:${lead.phone.replace(/[^+\d]/g, "")}`}>{lead.phone}<Phone aria-hidden="true" className="size-3.5 text-muted" /></a> : "—"}</td>
                  <td><div className="min-w-28">
                    <span className="font-medium">{lead.company || "—"}</span>
                    {lead.city && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><MapPin aria-hidden="true" className="size-3" /> {lead.city}</p>}
                  </div></td>
                  <td><span className="chip whitespace-nowrap bg-paper text-ink-soft ring-line">{leadSourceLabels[lead.source]}</span></td>
                  <td><StatusBadge kind="lead" value={lead.stage} className="whitespace-nowrap" /></td>
                  <td>{team.get(lead.ownerId) ?? (lead.ownerId ? "Owner unavailable" : "Unassigned")}</td>
                  <td className="whitespace-nowrap text-muted">{formatDate(lead.createdAt)}</td>
                  {isAdmin && <td><div className="flex gap-1">
                    <button type="button" className="icon-btn size-8" title="Edit lead" aria-label={`Edit ${lead.name}`} onClick={() => setEditing(lead)}>
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>
                    <button type="button" className="icon-btn size-8 text-clay" title="Delete lead"
                      aria-label={`Delete ${lead.name}`} onClick={() => { setDeleteError(""); setDeleteTarget(lead); }}>
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div></td>}
                </tr>)}</tbody>
              </table>
            </div>}
    </section>
    {hydrated && pagination.total > 0 && <Pagination label="Lead pages" {...pagination}
      summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} leads`} />}
    {preview && <LeadPreview
      key={preview.id}
      lead={preview}
      onClose={() => setPreview(undefined)}
      onEdit={isAdmin ? (lead) => { setPreview(undefined); setEditing(lead); } : undefined}
      onDelete={isAdmin ? (lead) => { setPreview(undefined); setDeleteError(""); setDeleteTarget(lead); } : undefined}
    />}
    {isAdmin && editing && <AddLeadModal open lead={editing} onClose={() => setEditing(undefined)} />}
    {isAdmin && deleteTarget && <Modal open size="sm" title="Delete lead?" description={deleteTarget.name}
      onClose={() => { if (!pending.current) setDeleteTarget(undefined); }} footer={<>
        <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
        <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeLead()}>{deleting ? "Deleting..." : "Delete lead"}</button>
      </>}>
      <p className="text-sm text-muted">This permanently removes the lead and its notes.</p>
      {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
    </Modal>}
  </div>;
}
