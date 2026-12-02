"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  CalendarDays,
  Globe2,
  GripVertical,
  Instagram,
  Mail,
  MessageCircle,
  PhoneCall,
  Plus,
  Search,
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
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { AddLeadModal } from "@/components/leads/add-lead-modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { leadSourceLabels } from "@/lib/lead-sources";

const boardStages: Array<{ id: LeadStage; label: string; accent: string }> = [
  ...leadStages.map((stage) => ({ id: stage.id as LeadStage, label: stage.label, accent: stage.accent })),
  { id: "lost", label: "Lost", accent: "#B06A7A" },
];

const sourceIcons: Record<LeadSource, React.ReactNode> = {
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
  const { state, user, moveLead, updateLead, deleteLead } = useCrm();
  const isAdmin = user?.role === "admin";
  const team = state.insights.team;
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [defaultStage, setDefaultStage] = useState<LeadStage>("new");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStage | null>(null);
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

  const stats = useMemo(() => {
    const open = state.leads.filter((lead) => !["won", "lost"].includes(lead.stage));
    const openValue = open.reduce((sum, lead) => sum + lead.value, 0);
    const weighted = open.reduce((sum, lead) => sum + (lead.value * lead.probability) / 100, 0);
    const won = state.leads.filter((lead) => lead.stage === "won");
    const lost = state.leads.filter((lead) => lead.stage === "lost");
    const winRate = won.length + lost.length > 0 ? (won.length / (won.length + lost.length)) * 100 : 0;
    return { open: open.length, openValue, weighted, wonValue: won.reduce((sum, lead) => sum + lead.value, 0), winRate };
  }, [state.leads]);

  const topForecast = useMemo(
    () =>
      [...state.leads]
        .filter((lead) => !["won", "lost"].includes(lead.stage))
        .sort((a, b) => b.probability - a.probability || b.value - a.value)[0],
    [state.leads],
  );

  const handleDrop = (stage: LeadStage) => {
    if (!dragging) return;
    const lead = state.leads.find((item) => item.id === dragging);
    moveLead(dragging, stage);
    setDragging(null);
    setOverStage(null);
    if (lead && lead.stage !== stage) {
      toast({
        title: `Moved to ${leadStageLabels[stage]}`,
        description: `${lead.name} is now ${stage === "won" ? "a happy customer" : `in ${leadStageLabels[stage].toLowerCase()}`}.`,
        tone: stage === "lost" ? "info" : "success",
      });
    }
  };

  const moveSelected = async (stage: LeadStage) => {
    if (!selected) return;
    try {
      await updateLead(selected.id, { stage });
      setSelected((current) => current?.id === selected.id ? { ...current, stage } : current);
      toast({ title: `Moved to ${leadStageLabels[stage]}`, description: selected.name });
    } catch (caught) {
      toast({ title: "Could not move lead", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    }
  };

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
            <button type="button" className="btn-secondary hidden sm:inline-flex" onClick={() => toast({ title: "Pipeline exported", description: "A snapshot of all opportunities is ready.", tone: "info" })}>
              <ArrowUpRight className="size-3.5" /> Export pipeline
            </button>
            <button
              type="button"
              onClick={() => {
                setDefaultStage("new");
                setAddOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="size-3.5" /> Add lead
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Open pipeline", value: currency(stats.openValue, true), hint: `${stats.open} active opportunities`, icon: <Target className="size-4" />, accent: "#2f7a54" },
          { label: "Weighted forecast", value: currency(stats.weighted, true), hint: "Based on probability", icon: <TrendingUp className="size-4" />, accent: "#c9a24b" },
          { label: "Won this quarter", value: currency(stats.wonValue, true), hint: "Closed-won value", icon: <Sparkles className="size-4" />, accent: "#4e7a8a" },
          { label: "Win rate", value: `${stats.winRate.toFixed(0)}%`, hint: "Won vs. lost deals", icon: <ArrowUpRight className="size-4" />, accent: "#8a6bbe" },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span className="flex size-7 items-center justify-center rounded-full" style={{ background: `${stat.accent}18`, color: stat.accent }}>
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[25px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-[300px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search leads, companies or tags…"
            className="input pl-9 text-[12.5px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Lead source" value={source} onChange={(event) => setSource(event.target.value)} className="select w-auto py-2 text-[11.5px]">
            <option value="all">All sources</option>
            {Object.entries(leadSourceLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select value={owner} onChange={(event) => setOwner(event.target.value)} className="select w-auto py-2 text-[11.5px]">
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
        </div>
      </div>

      <div className="scroll-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {boardStages.map((stage) => {
          const stageLeads = filtered.filter((lead) => lead.stage === stage.id);
          const value = stageLeads.reduce((sum, lead) => sum + lead.value, 0);
          const isOver = overStage === stage.id;
          return (
            <div
              key={stage.id}
              onDragOver={(event) => {
                event.preventDefault();
                setOverStage(stage.id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                  setOverStage((current) => (current === stage.id ? null : current));
                }
              }}
              onDrop={() => handleDrop(stage.id)}
              className={cn("kanban-column transition-colors", isOver && "border-emerald/40 bg-mint/20")}
            >
              <div className="mb-2 flex items-center justify-between gap-2 px-1.5">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ backgroundColor: stage.accent }} />
                  <span className="text-[12px] font-bold text-ink">{stage.label}</span>
                  <span className="rounded-full bg-surface px-1.5 py-0.5 text-[9.5px] font-bold text-muted tabular">
                    {stageLeads.length}
                  </span>
                </div>
                <span className="text-[9.5px] font-semibold text-muted tabular">{currency(value, true)}</span>
              </div>

              <div className="scroll-thin flex-1 space-y-2 overflow-y-auto pr-0.5" style={{ maxHeight: 580 }}>
                <AnimatePresence initial={false}>
                  {stageLeads.map((lead) => {
                    const ownerMember = team.find((member) => member.id === lead.ownerId);
                    return (
                      <motion.article
                        layout
                        key={lead.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: dragging === lead.id ? 0.45 : 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97 }}
                        transition={{ duration: 0.18 }}
                        draggable
                        onDragStart={(event) => {
                          setDragging(lead.id);
                          (event as unknown as DragEvent).dataTransfer?.setData("text/plain", lead.id);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setOverStage(null);
                        }}
                        onClick={() => {
                          setSelected(lead);
                          setNote("");
                        }}
                        className={cn(
                          "group cursor-grab rounded-2xl border border-line/80 bg-surface p-3 shadow-[0_1px_1px_rgba(20,36,28,0.03)] transition hover:-translate-y-0.5 hover:border-emerald/25 hover:shadow-card active:cursor-grabbing",
                          dragging === lead.id && "ring-2 ring-emerald/20",
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <Avatar initials={lead.initials} name={lead.name} accent={lead.accent} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1">
                              <p className="truncate text-[12px] font-bold text-ink">{lead.name}</p>
                              <GripVertical className="size-3 shrink-0 text-line opacity-0 transition group-hover:opacity-100" />
                            </div>
                            <p className="truncate text-[10px] text-muted">{lead.company ?? lead.city}</p>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-ink tabular">{currency(lead.value, true)}</span>
                          <span className="chip bg-paper text-muted ring-line">
                            {sourceIcons[lead.source]}
                            <span className="capitalize">{lead.source.replace("-", " ")}</span>
                          </span>
                        </div>

                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-deep">
                          <div className="h-full rounded-full bg-emerald/60" style={{ width: `${lead.probability}%` }} />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-muted">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="size-2.5" /> {formatDateValue(lead.expectedCloseAt)}
                          </span>
                          <span className="tabular">{lead.probability}% likely</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between border-t border-line/50 pt-2">
                          {ownerMember ? (
                            <span className="flex items-center gap-1.5">
                              <Avatar initials={ownerMember.initials} name={ownerMember.name} accent={ownerMember.avatarColor} size="xs" />
                              <span className="text-[9px] text-muted">{ownerMember.name.split(" ")[0]}</span>
                            </span>
                          ) : (
                            <span className="text-[9px] text-muted">{lead.ownerId ? "Owner unavailable" : "Unassigned"}</span>
                          )}
                          <span className="flex items-center gap-1 text-[9px] font-semibold text-muted">
                            <Mail className="size-2.5" /> {lead.email.split("@")[0]}
                          </span>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>

                {stageLeads.length === 0 ? (
                  <div className="flex h-24 flex-col items-center justify-center rounded-2xl border border-dashed border-line/80 text-[10.5px] text-muted">
                    <span>No leads here</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDefaultStage(stage.id);
                        setAddOpen(true);
                      }}
                      className="mt-1 flex items-center gap-0.5 font-bold text-forest hover:underline"
                    >
                      <Plus className="size-3" /> Add one
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDefaultStage(stage.id);
                  setAddOpen(true);
                }}
                className="mt-2 flex items-center justify-center gap-1 rounded-xl border border-dashed border-line/80 py-2 text-[10.5px] font-semibold text-muted transition hover:border-emerald/30 hover:text-forest"
              >
                <Plus className="size-3" /> Add lead
              </button>
            </div>
          );
        })}
      </div>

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

      <AddLeadModal open={addOpen} onClose={() => setAddOpen(false)} defaultStage={defaultStage} />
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
              >
                <Mail className="size-3.5" /> Email
              </button>
              <button type="button" onClick={() => moveSelected("won")} className="btn-primary text-[11.5px]">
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
                <p className="mt-0.5 text-[9.5px] text-muted">{selected.probability}% probability</p>
              </div>
            </div>

            <div>
              <p className="eyebrow mb-2">Move to stage</p>
              <div className="flex flex-wrap gap-1.5">
                {boardStages.map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => moveSelected(stage.id)}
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
