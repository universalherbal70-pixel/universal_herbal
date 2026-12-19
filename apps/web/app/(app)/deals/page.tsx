"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Briefcase, Building2, Mail, Plus, Sparkles, Target, UserRound, X } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { PipelineBoard, PipelineCard } from "@/components/ui/pipeline-board";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { PageHeader } from "@/components/ui/page-header";
import { addDealNote, listDeals, listLeads, moveDeal, updateLead } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { leadSourceLabels } from "@/lib/lead-sources";
import { cn } from "@/lib/utils";
import { combinedDeals, pipelineDeal, dealStages as stages, type DealStage } from "@/lib/deals";

type Deal = ReturnType<typeof pipelineDeal>;

function dealTitle(deal: Deal) {
  return deal.details?.deal ? deal.name : deal.company?.trim() || deal.name;
}

function createDealHref(stage: DealStage = "qualified") {
  return `/deals/new?stage=${stage}`;
}

export default function DealsPage() {
  const { state, user, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [load, setLoad] = useState({ status: "loading", message: "" });
  const [retry, setRetry] = useState(0);
  const [moving, setMoving] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    Promise.all([listDeals(), listLeads()]).then(([deals, leads]) => {
      if (!current) return;
      setDeals(combinedDeals(deals.data, leads.data));
      setLoad({ status: "ready", message: "" });
    }).catch((error: unknown) => {
      if (current) setLoad({ status: "error", message: error instanceof Error ? error.message : "Could not load deals." });
    });
    return () => { current = false; };
  }, [retry, user?.id]);

  const query = search.trim().toLowerCase();
  const filtered = deals.filter((deal) =>
    (stageFilter === "all" || deal.stage === stageFilter) &&
    [deal.name, deal.company, deal.email, deal.phone, deal.details?.deal?.contactName].some((value) => value?.toLowerCase().includes(query)),
  );
  const open = filtered.filter(({ stage }) => stage !== "won" && stage !== "lost");
  const openValue = open.reduce((sum, deal) => sum + deal.value, 0);
  const wonValue = filtered.reduce((sum, deal) => sum + (deal.stage === "won" ? deal.value : 0), 0);
  const selected = deals.find((deal) => deal.id === selectedId);

  function ownerName(deal: Deal) {
    if (deal.ownerId === user?.id) return user.name;
    return state.insights.team.find(({ id }) => id === deal.ownerId)?.name
      ?? deal.ownerName ?? (deal.ownerId ? "Owner unavailable" : "Unassigned");
  }

  async function changeStage(deal: Deal, stage: DealStage) {
    if (deal.stage === stage || pending.current.has(deal.id)) return;
    pending.current.add(deal.id);
    setMoving((current) => [...current, deal.id]);
    try {
      const updated = deal.origin === "lead"
        ? await updateLead(deal.recordId, { stage })
        : await moveDeal(deal.recordId, stage);
      setDeals((current) => current.map((item) => item.id === deal.id ? pipelineDeal(updated, deal.origin) : item));
      void reloadWorkspace();
      toast({ title: "Deal stage updated" });
    } catch (error) {
      toast({ title: "Could not move deal", description: error instanceof Error ? error.message : undefined, tone: "error" });
    } finally {
      pending.current.delete(deal.id);
      setMoving((current) => current.filter((id) => id !== deal.id));
    }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !note.trim() || savingNote || moving.includes(selected.id)) return;
    setSavingNote(true);
    try {
      const updated = selected.origin === "lead"
        ? await updateLead(selected.recordId, { notes: [selected.notes, note.trim()].filter(Boolean).join("\n\n") })
        : await addDealNote(selected.recordId, note.trim());
      setDeals((current) => current.map((deal) => deal.id === selected.id ? pipelineDeal(updated, selected.origin) : deal));
      void reloadWorkspace();
      setNote("");
    } catch (error) {
      toast({ title: "Could not save note", description: error instanceof Error ? error.message : undefined, tone: "error" });
    } finally {
      setSavingNote(false);
    }
  }

  const previewBusy = savingNote || Boolean(selected && moving.includes(selected.id));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Sales"
        title="Deals"
        description="Track deals from first contact through closing."
        actions={<Link href={createDealHref()} className="btn-primary"><Plus aria-hidden="true" className="size-4" /> Create Deal</Link>}
      />

      <SummaryCards className="sm:grid-cols-3" stats={[
        { label: "Open deals", value: open.length.toLocaleString("en-IN"), icon: <Briefcase className="size-4" />, accent: "#8a6bbe" },
        { label: "Open pipeline value", value: currency(openValue), icon: <Target className="size-4" />, accent: "#2f7a54" },
        { label: "Won value", value: currency(wonValue), icon: <Sparkles className="size-4" />, accent: "#4e7a8a" },
      ]} />

      <SearchFilters search={search} onSearch={setSearch} label="Search deals" placeholder="Search deals, accounts or contacts">
        <select aria-label="Filter by deal stage" className="select w-auto py-2 text-[11.5px]" value={stageFilter} onChange={(event) => setStageFilter(event.target.value)}>
          <option value="all">All stages</option>
          {stages.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        {(search || stageFilter !== "all") && (
          <button type="button" className="btn-ghost text-[11px]" onClick={() => { setSearch(""); setStageFilter("all"); }}>
            <X className="size-3" /> Clear
          </button>
        )}
      </SearchFilters>

      {load.status === "error" ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {load.message}
          <button type="button" className="btn-secondary" onClick={() => {
            setLoad({ status: "loading", message: "" });
            setRetry((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : load.status === "ready" ? (
        <PipelineBoard
          label="Deal stages"
          itemLabel="deal"
          stages={stages.filter(({ id }) => stageFilter === "all" || stageFilter === id)}
          items={filtered}
          onMove={(deal, stage) => void changeStage(deal, stage)}
          canMove={(deal) => !moving.includes(deal.id)}
          addHref={(stage) => stage === "won" || stage === "lost" ? undefined : createDealHref(stage)}
          emptyText={query ? "No matches" : undefined}
          renderCard={(deal, draggable) => {
            const company = deal.company?.trim();
            const dealDetails = deal.details?.deal;
            const contact = dealDetails ? dealDetails.contactName : company ? deal.name : undefined;
            const isMoving = moving.includes(deal.id);
            return (
              <PipelineCard
                title={
                  <button type="button" draggable={false} aria-haspopup="dialog" onClick={() => { setNote(""); setSelectedId(deal.id); }}
                    className="text-left hover:text-forest hover:underline">
                    {dealTitle(deal)}
                  </button>
                }
                subtitle={[dealDetails ? company : undefined, contact].filter(Boolean).join(" / ")}
                icon={<span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint/55 text-forest"><Building2 aria-hidden="true" className="size-4" /></span>}
                value={deal.value}
                probability={deal.probability}
                closeAt={deal.actualCloseAt ?? deal.expectedCloseAt}
                closed={deal.stage === "won" && Boolean(deal.actualCloseAt)}
                footer={(
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="flex items-center gap-1.5">
                      <UserRound aria-hidden="true" className="size-3.5 shrink-0" /> {ownerName(deal)}
                    </span>
                    {isMoving && <span role="status">Moving...</span>}
                  </div>
                )}
                draggable={draggable}
              />
            );
          }}
        />
      ) : <p role="status" className="text-sm text-muted">Loading deals...</p>}

      <Modal
        open={Boolean(selected)}
        title={selected ? dealTitle(selected) : "Deal"}
        description={selected?.company}
        onClose={() => { if (!savingNote) setSelectedId(null); }}
        footer={selected && (
          <div className="flex flex-wrap justify-end gap-2">
            <Link href={selected.href} className="btn-secondary">View details</Link>
            {selected.email && !selected.details?.emailOptOut ? (
              <a href={`mailto:${encodeURIComponent(selected.email).replace(/%40/g, "@")}`} className="btn-secondary">
                <Mail aria-hidden="true" className="size-3.5" /> Email
              </a>
            ) : (
              <button type="button" disabled className="btn-secondary">
                <Mail aria-hidden="true" className="size-3.5" /> Email
              </button>
            )}
            <button type="button" className="btn-primary" disabled={previewBusy || selected.stage === "won"}
              onClick={() => void changeStage(selected, "won")}>
              <Sparkles aria-hidden="true" className="size-3.5" /> {selected.stage === "won" ? "Won" : "Mark won"}
            </button>
          </div>
        )}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-line/70 bg-paper/40 p-3">
              <Avatar initials={selected.initials} name={selected.name} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[12.5px] font-bold text-ink">{selected.company || selected.name}</p>
                {selected.email && <p className="break-all text-[11px] text-muted">{selected.email}</p>}
                {selected.phone && <p className="text-[11px] text-muted">{selected.phone}</p>}
              </div>
              <div className="text-right">
                <p className="display text-[20px] leading-none text-ink tabular">{currency(selected.value, true)}</p>
                <p className="mt-0.5 text-[9.5px] text-muted">{selected.probability == null ? "Probability missing" : `${selected.probability}% probability`}</p>
              </div>
            </div>

            <div>
              <p className="eyebrow mb-2">Move to stage</p>
              <div className="flex flex-wrap gap-1.5">
                {stages.map((stage) => (
                  <button key={stage.id} type="button" aria-pressed={selected.stage === stage.id}
                    disabled={previewBusy} onClick={() => void changeStage(selected, stage.id)}
                    className={cn(
                      "rounded-full border px-2.5 py-1.5 text-[10.5px] font-semibold transition",
                      selected.stage === stage.id ? "border-transparent text-white" : "border-line bg-surface text-ink-soft hover:border-emerald/30",
                    )}
                    style={selected.stage === stage.id ? { backgroundColor: stage.accent } : undefined}>
                    {stage.label}
                  </button>
                ))}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-line/70 p-3">
                <dt className="eyebrow">Source</dt>
                <dd className="mt-1 text-[11.5px] font-semibold text-ink-soft">{leadSourceLabels[selected.source]}</dd>
              </div>
              <div className="rounded-xl border border-line/70 p-3">
                <dt className="eyebrow">Expected close</dt>
                <dd className="mt-1 text-[11.5px] font-semibold text-ink-soft">{formatDate(selected.expectedCloseAt)}</dd>
              </div>
            </dl>

            <div>
              <p className="eyebrow mb-1.5">Notes</p>
              <p className="whitespace-pre-wrap break-words rounded-xl bg-paper/50 p-3 text-[11.5px] leading-relaxed text-ink-soft">
                {selected.notes || "No notes yet."}
              </p>
              <form onSubmit={saveNote} className="mt-2 flex gap-2">
                <input value={note} onChange={(event) => setNote(event.target.value)} aria-label="Deal note"
                  placeholder="Add context, next step or a little reminder?" className="input text-[12px]"
                  disabled={savingNote} maxLength={2000} />
                <button type="submit" disabled={previewBusy || !note.trim()} className="btn-primary shrink-0 text-[11px]">
                  {savingNote ? "Saving?" : "Add"}
                </button>
              </form>
            </div>

            {selected.tags.length > 0 && (
              <ul aria-label="Deal tags" className="flex flex-wrap gap-1.5">
                {Array.from(new Set(selected.tags)).map((tag) => (
                  <li key={tag} className="rounded-full border border-emerald/15 bg-mint/50 px-2.5 py-1 text-[10.5px] font-medium text-forest">#{tag}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
