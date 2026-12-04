"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Download,
  Globe2,
  Instagram,
  Mail,
  MessageCircle,
  PhoneCall,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Target,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { Lead, LeadSource, LeadStage } from "@herbal/types";
import { currency, formatDate as formatDateValue, leadStageLabels } from "@herbal/shared";
import { leadStages } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { PipelineBoard, PipelineCard } from "@/components/ui/pipeline-board";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { AddLeadModal } from "@/components/leads/add-lead-modal";
import { useToast } from "@/components/ui/toast";
import { cn, downloadCsv } from "@/lib/utils";
import { leadSourceLabels } from "@/lib/lead-sources";

const boardStages: Array<{ id: LeadStage; label: string; accent: string }> = [
  ...leadStages.map((stage) => ({ id: stage.id as LeadStage, label: stage.label, accent: stage.accent })),
  { id: "lost", label: "Lost", accent: "#B06A7A" },
];

const sourceIcons: Record<LeadSource, React.ReactNode> = {
  unknown: <Target className="size-3" />,
  website: <Globe2 className="size-3" />,
  referral: <Users className="size-3" />,
  instagram: <Instagram className="size-3" />,
  expo: <Store className="size-3" />,
  whatsapp: <MessageCircle className="size-3" />,
  "cold-call": <PhoneCall className="size-3" />,
  marketplace: <ShoppingBag className="size-3" />,
};

export default function LeadsPage() {
  return (
    <Suspense fallback={<PageHeader eyebrow="Opportunities" title="Leads" />}>
      <LeadsBoard />
    </Suspense>
  );
}

function LeadsBoard() {
  const searchParams = useSearchParams();
  const requestedSource = searchParams.get("source");
  const source = requestedSource && Object.hasOwn(leadSourceLabels, requestedSource)
    ? requestedSource
    : "all";
  const { state, hydrated, user, updateLead, deleteLead } = useCrm();
  const isAdmin = user?.role === "admin";
  const team = state.insights.team;
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("all");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const pendingMoves = useRef(new Set<string>());
  const [moving, setMoving] = useState<string[]>([]);
  const [note, setNote] = useState("");

  const setSource = (value: string) => {
    const url = new URL(window.location.href);
    if (value === "all") {
      url.searchParams.delete("source");
    } else {
      url.searchParams.set("source", value);
    }
    window.history.replaceState(null, "", url);
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return state.leads.filter((lead) => {
      const matchesSearch =
        !term ||
        `${lead.name} ${lead.company ?? ""} ${lead.city} ${lead.email} ${lead.tags.join(" ")}`
          .toLowerCase()
          .includes(term);
      const matchesSource = source === "all" || lead.source === source;
      const matchesOwner = owner === "all" || lead.ownerId === owner;
      return matchesSearch && matchesSource && matchesOwner;
    });
  }, [state.leads, search, source, owner]);

  function exportLeads() {
    const spreadsheetText = (value?: string | null) =>
      value && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;

    downloadCsv(
      "chemical-crm-leads.csv",
      ["Name", "Company", "Email", "Phone", "City", "Source", "Stage", "Owner", "Value", "Win probability (%)", "Expected close date"],
      filtered.map((lead) => [
        spreadsheetText(lead.name),
        spreadsheetText(lead.company),
        spreadsheetText(lead.email),
        spreadsheetText(lead.phone),
        spreadsheetText(lead.city),
        lead.source ? leadSourceLabels[lead.source] : undefined,
        leadStageLabels[lead.stage],
        spreadsheetText(team.find((member) => member.id === lead.ownerId)?.name ?? lead.ownerName),
        lead.value,
        lead.probability,
        lead.expectedCloseAt,
      ]),
    );
  }

  const stats = useMemo(() => {
    const open = state.leads.filter((lead) => !["won", "lost"].includes(lead.stage));
    const openValue = open.reduce((sum, lead) => sum + lead.value, 0);
    const weighted = open.reduce((sum, lead) => sum + (lead.value * (lead.probability ?? 0)) / 100, 0);
    const won = state.leads.filter((lead) => lead.stage === "won");
    const lost = state.leads.filter((lead) => lead.stage === "lost");
    const winRate = won.length + lost.length > 0 ? (won.length / (won.length + lost.length)) * 100 : 0;
    return { open: open.length, openValue, weighted, wonValue: won.reduce((sum, lead) => sum + lead.value, 0), winRate };
  }, [state.leads]);

  const topForecast = useMemo(
    () =>
      [...state.leads]
        .filter((lead) => !["won", "lost"].includes(lead.stage) && lead.probability != null)
        .sort((a, b) => (b.probability ?? 0) - (a.probability ?? 0) || b.value - a.value)[0],
    [state.leads],
  );

  async function changeStage(lead: Lead, stage: LeadStage) {
    if (lead.stage === stage || pendingMoves.current.has(lead.id)) return;
    pendingMoves.current.add(lead.id);
    setMoving((current) => [...current, lead.id]);
    try {
      await updateLead(lead.id, { stage });
      setSelected((current) => current?.id === lead.id ? { ...current, stage } : current);
      toast({ title: `Moved to ${leadStageLabels[stage]}`, description: lead.name });
    } catch (caught) {
      toast({ title: "Could not move lead", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      pendingMoves.current.delete(lead.id);
      setMoving((current) => current.filter((id) => id !== lead.id));
    }
  }

  const addNote = async () => {
    if (!selected || !note.trim()) return;
    const stamped = `${note.trim()} · ${formatDateValue(new Date())}`;
    const notes = selected.notes ? `${selected.notes}\n\n${stamped}` : stamped;
    try {
      await updateLead(selected.id, { notes });
      setSelected((current) => current?.id === selected.id ? { ...current, notes } : current);
      setNote("");
      toast({ title: "Note saved" });
    } catch (caught) {
      toast({ title: "Could not save note", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    }
  };

  const removeSelected = async () => {
    if (!isAdmin || !selected || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteLead(selected.id);
      toast({ title: "Lead deleted", description: selected.name });
      setSelected(null);
      setDeleteOpen(false);
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : "Could not delete the lead.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Opportunities"
        title="Leads"
        description="A living pipeline of people who might grow with you. Drag a card, or open it for the full story."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={exportLeads} disabled={!hydrated || !filtered.length}>
              <Download aria-hidden="true" className="size-3.5" /> Export
            </button>
            <Link href="/leads/new" className="btn-primary">
              <Plus className="size-3.5" /> Add lead
            </Link>
          </>
        }
      />

      <SummaryCards className="xl:grid-cols-5" stats={[
        { label: "Total leads", value: hydrated ? state.leads.length.toLocaleString() : "—", hint: "Includes open, won and lost leads", icon: <Users className="size-4" />, accent: "#2f7a54" },
        { label: "Open pipeline", value: currency(stats.openValue, true), hint: `${stats.open} open leads`, icon: <Target className="size-4" />, accent: "#2f7a54" },
        { label: "Weighted forecast", value: currency(stats.weighted, true), hint: "Based on probability", icon: <TrendingUp className="size-4" />, accent: "#c9a24b" },
        { label: "Won this quarter", value: currency(stats.wonValue, true), hint: "Closed-won value", icon: <Sparkles className="size-4" />, accent: "#4e7a8a" },
        { label: "Win rate", value: `${stats.winRate.toFixed(0)}%`, hint: "Won vs. lost deals", icon: <ArrowUpRight className="size-4" />, accent: "#8a6bbe" },
      ]} />

      <SearchFilters search={search} onSearch={setSearch} label="Search leads" placeholder="Search leads, companies or tags">
        <select aria-label="Lead source" value={source} onChange={(event) => setSource(event.target.value)} className="select w-auto py-2 text-[11.5px]">
          <option value="all">All sources</option>
          {Object.entries(leadSourceLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select aria-label="Lead owner" value={owner} onChange={(event) => setOwner(event.target.value)} className="select w-auto py-2 text-[11.5px]">
          <option value="all">All owners</option>
          {team.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
        {(search || source !== "all" || owner !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSource("all");
              setOwner("all");
            }}
            className="btn-ghost text-[11px]"
          >
            <X className="size-3" /> Clear
          </button>
        )}
      </SearchFilters>

      {hydrated ? (
        <PipelineBoard
          label="Lead stages"
          itemLabel="lead"
          stages={boardStages}
          items={filtered}
          onMove={(lead, stage) => void changeStage(lead, stage)}
          canMove={(lead) => !moving.includes(lead.id)}
          addHref={(stage) => `/leads/new?stage=${stage}`}
          renderCard={(lead, draggable) => {
            const owner = team.find((member) => member.id === lead.ownerId);
            return (
              <PipelineCard
                title={
                  <button
                    type="button"
                    className="text-left hover:text-forest hover:underline"
                    onClick={() => { setSelected(lead); setNote(""); }}
                  >
                    {lead.name}
                  </button>
                }
                subtitle={lead.company || lead.city}
                icon={<Avatar initials={lead.initials} name={lead.name} accent={lead.accent} size="sm" />}
                value={lead.value}
                probability={lead.probability}
                closeAt={lead.actualCloseAt ?? lead.expectedCloseAt}
                closed={lead.stage === "won" && Boolean(lead.actualCloseAt)}
                detail={<span className="chip bg-paper text-muted ring-line">{sourceIcons[lead.source]} {leadSourceLabels[lead.source]}</span>}
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="flex items-center gap-1.5">
                      {owner && <Avatar initials={owner.initials} name={owner.name} accent={owner.avatarColor} size="xs" />}
                      {owner?.name ?? lead.ownerName ?? (lead.ownerId ? "Owner unavailable" : "Unassigned")}
                    </span>
                    {moving.includes(lead.id) && <span role="status">Moving...</span>}
                  </div>
                }
                draggable={draggable}
              />
            );
          }}
        />
      ) : <p role="status" className="text-sm text-muted">Loading leads...</p>}

      <div className="card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft/60 text-amber-800">
            <Sparkles className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {stats.open > 0 ? "Forecast from the open pipeline" : "No open pipeline to forecast"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {stats.open > 0
                ? `${stats.open} open ${stats.open === 1 ? "lead carries" : "leads carry"} ${currency(stats.openValue, true)} in value.${topForecast ? ` ${topForecast.name} has the highest recorded probability (${topForecast.probability}%).` : ""}`
                : "New leads will appear here as they are added."}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-mint/50 px-3 py-1.5 text-[10.5px] font-bold text-forest">
          {stats.open > 0 ? `${currency(stats.weighted, true)} weighted` : "—"}
        </span>
      </div>

      {isAdmin && editingLead ? <AddLeadModal open lead={editingLead} onClose={() => setEditingLead(null)} /> : null}

      <Modal
        open={Boolean(selected) && !deleteOpen}
        onClose={() => setSelected(null)}
        title={selected?.name ?? "Lead"}
        description={selected?.company}
        size="md"
        footer={
          selected ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Link href={`/leads/${selected.id}`} className="btn-secondary">View details</Link>
              {isAdmin ? (
                <>
                  <button type="button" className="btn-secondary" onClick={() => {
                    setEditingLead(selected);
                    setSelected(null);
                  }}>Edit lead</button>
                  <button type="button" className="btn-secondary text-clay" onClick={() => {
                    setDeleteError("");
                    setDeleteOpen(true);
                  }}>Delete lead</button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  toast({ title: "Email ready", description: `A kind note to ${selected.email} is drafted.`, tone: "info" });
                }}
                className="btn-secondary text-[11.5px]"
                disabled={!selected.email || selected.details?.emailOptOut}
              >
                <Mail className="size-3.5" /> Email
              </button>
              <button type="button" disabled={moving.includes(selected.id)} onClick={() => void changeStage(selected, "won")} className="btn-primary text-[11.5px]">
                <Sparkles className="size-3.5" /> Mark won
              </button>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-line/70 bg-paper/40 p-3">
              <Avatar initials={selected.initials} name={selected.name} accent={selected.accent} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-bold text-ink">{selected.company ?? "Independent"}</p>
                <p className="text-[11px] text-muted">{selected.email}</p>
                <p className="text-[11px] text-muted">{selected.phone}</p>
              </div>
              <div className="text-right">
                <p className="display text-[20px] leading-none text-ink tabular">{currency(selected.value, true)}</p>
                <p className="mt-0.5 text-[9.5px] text-muted">{selected.probability == null ? "Probability missing" : `${selected.probability}% probability`}</p>
              </div>
            </div>

            <div>
              <p className="eyebrow mb-2">Move to stage</p>
              <div className="flex flex-wrap gap-1.5">
                {boardStages.map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={moving.includes(selected.id)}
                    onClick={() => void changeStage(selected, stage.id)}
                    className={cn(
                      "rounded-full border px-2.5 py-1.5 text-[10.5px] font-semibold transition",
                      selected.stage === stage.id
                        ? "border-transparent text-white"
                        : "border-line bg-surface text-ink-soft hover:border-emerald/30",
                    )}
                    style={selected.stage === stage.id ? { backgroundColor: stage.accent } : undefined}
                  >
                    {stage.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-line/70 p-3">
                <p className="eyebrow">Source</p>
                <p className="mt-1 text-[11.5px] font-semibold capitalize text-ink-soft">
                  {selected.source.replace("-", " ")}
                </p>
              </div>
              <div className="rounded-xl border border-line/70 p-3">
                <p className="eyebrow">Expected close</p>
                <p className="mt-1 text-[11.5px] font-semibold text-ink-soft">
                  {formatDateValue(selected.expectedCloseAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="eyebrow mb-1.5">Notes</p>
              <p className="rounded-xl bg-paper/50 p-3 text-[11.5px] leading-relaxed text-ink-soft">
                {selected.notes ?? "No notes yet. Add the first one below."}
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Add context, next step or a little reminder…"
                  className="input text-[12px]"
                />
                <button type="button" onClick={addNote} disabled={!note.trim()} className="btn-primary shrink-0 text-[11px]">
                  Add
                </button>
              </div>
            </div>

            {selected.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selected.tags.map((tag) => (
                  <span key={tag} className="chip bg-mint/50 text-forest ring-emerald/10">
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {isAdmin && selected && deleteOpen ? (
        <Modal
          open
          size="sm"
          title="Delete lead?"
          description={selected.name}
          onClose={() => { if (!deleting) setDeleteOpen(false); }}
          footer={
            <>
              <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteOpen(false)}>Cancel</button>
              <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeSelected()}>
                {deleting ? "Deleting…" : "Delete lead"}
              </button>
            </>
          }
        >
          <p className="text-sm text-muted">This permanently removes the lead and its notes from the pipeline.</p>
          {deleteError ? <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p> : null}
        </Modal>
      ) : null}

      {filtered.length === 0 ? (
        <div className="hidden">
          <EmptyState title="No leads match" />
        </div>
      ) : null}
    </div>
  );
}
