"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Download,
  Globe2,
  Instagram,
  List,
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
import { currency, leadStageLabels } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { PipelineBoard, PipelineCard } from "@/components/ui/pipeline-board";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { boardStages, LeadPreview } from "@/components/leads/lead-preview";
import { AddLeadModal } from "@/components/leads/add-lead-modal";
import { useToast } from "@/components/ui/toast";
import { downloadCsv } from "@/lib/utils";
import { leadSourceLabels } from "@/lib/lead-sources";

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

export function LeadPipeline() {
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
  const [stageFilter, setStageFilter] = useState("all");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const pendingMoves = useRef(new Set<string>());
  const [moving, setMoving] = useState<string[]>([]);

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
      return matchesSearch && matchesSource && matchesOwner && (stageFilter === "all" || lead.stage === stageFilter);
    });
  }, [state.leads, search, source, owner, stageFilter]);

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
        eyebrow="Sales / Leads"
        title="Lead Pipeline"
        description="Move leads through their stages and review follow-ups."
        actions={
          <>
            <Link href={{ pathname: "/leads", query: source === "all" ? undefined : { source } }} className="btn-secondary">
              <List aria-hidden="true" className="size-3.5" /> Lead list
            </Link>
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
        { label: "Won lead value", value: currency(stats.wonValue, true), icon: <Sparkles className="size-4" />, accent: "#4e7a8a" },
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
        <select aria-label="Lead stage" value={stageFilter} onChange={(event) => setStageFilter(event.target.value)} className="select w-auto py-2 text-[11.5px]">
          <option value="all">All stages</option>
          {boardStages.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        {(search || source !== "all" || owner !== "all" || stageFilter !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSource("all");
              setOwner("all");
              setStageFilter("all");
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
          stages={boardStages.filter(({ id }) => stageFilter === "all" || id === stageFilter)}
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
                    onClick={() => setSelected(lead)}
                  >
                    {lead.name}
                  </button>
                }
                subtitle={lead.company || lead.city}
                icon={<Avatar initials={lead.initials} name={lead.name} size="sm" />}
                value={lead.value}
                probability={lead.probability}
                closeAt={lead.actualCloseAt ?? lead.expectedCloseAt}
                closed={lead.stage === "won" && Boolean(lead.actualCloseAt)}
                detail={<span className="chip bg-paper text-muted ring-line">{sourceIcons[lead.source]} {leadSourceLabels[lead.source]}</span>}
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="flex items-center gap-1.5">
                      {owner && <Avatar initials={owner.initials} name={owner.name} size="xs" />}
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

      {selected && !deleteOpen && (
        <LeadPreview
          key={selected.id}
          lead={selected}
          onClose={() => setSelected(null)}
          onMove={changeStage}
          moving={moving.includes(selected.id)}
          onEdit={isAdmin ? (lead) => { setEditingLead(lead); setSelected(null); } : undefined}
          onDelete={isAdmin ? () => { setDeleteError(""); setDeleteOpen(true); } : undefined}
        />
      )}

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
