"use client";

import { useState } from "react";
import Link from "next/link";
import { Mail, Sparkles } from "lucide-react";
import type { Lead, LeadStage } from "@herbal/types";
import { currency, formatDate as formatDateValue, leadStageLabels } from "@herbal/shared";
import { leadStages } from "@herbal/config";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";

export const boardStages: Array<{ id: LeadStage; label: string; accent: string }> = [
  ...leadStages.map((stage) => ({ id: stage.id as LeadStage, label: stage.label, accent: stage.accent })),
  { id: "lost", label: "Lost", accent: "#B06A7A" },
];

type LeadPreviewProps = {
  lead: Lead;
  onClose: () => void;
  onEdit?: (lead: Lead) => void;
  onDelete?: (lead: Lead) => void;
  onMove?: (lead: Lead, stage: LeadStage) => Promise<void>;
  moving?: boolean;
};

export function LeadPreview({ lead, onClose, onEdit, onDelete, onMove, moving }: LeadPreviewProps) {
  const { state, updateLead } = useCrm();
  const { toast } = useToast();
  const selected = state.leads.find((item) => item.id === lead.id) ?? lead;
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = saving || moving;

  async function changeStage(stage: LeadStage) {
    if (busy || selected.stage === stage) return;
    if (onMove) return onMove(selected, stage);
    setSaving(true);
    try {
      await updateLead(selected.id, { stage });
      toast({ title: `Moved to ${leadStageLabels[stage]}`, description: selected.name });
    } catch (caught) {
      toast({ title: "Could not move lead", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    if (busy || !note.trim()) return;
    const stamped = `${note.trim()} · ${formatDateValue(new Date())}`;
    const notes = selected.notes ? `${selected.notes}\n\n${stamped}` : stamped;
    setSaving(true);
    try {
      await updateLead(selected.id, { notes });
      setNote("");
      toast({ title: "Note saved" });
    } catch (caught) {
      toast({ title: "Could not save note", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={selected.name}
      description={selected.company}
      size="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Link href={`/leads/${encodeURIComponent(selected.id)}`} className="btn-secondary">View details</Link>
          {onEdit && <button type="button" className="btn-secondary" onClick={() => onEdit(selected)}>Edit lead</button>}
          {onDelete && <button type="button" className="btn-secondary text-clay" onClick={() => onDelete(selected)}>Delete lead</button>}
          <button
            type="button"
            onClick={() => {
              onClose();
              toast({ title: "Email ready", description: `A kind note to ${selected.email} is drafted.`, tone: "info" });
            }}
            className="btn-secondary text-[11.5px]"
            disabled={!selected.email || selected.details?.emailOptOut}
          >
            <Mail className="size-3.5" /> Email
          </button>
          <button type="button" disabled={busy} onClick={() => void changeStage("won")} className="btn-primary text-[11.5px]">
            <Sparkles className="size-3.5" /> Mark won
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-line/70 bg-paper/40 p-3">
          <Avatar initials={selected.initials} name={selected.name} size="lg" />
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
                disabled={busy}
                onClick={() => void changeStage(stage.id)}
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
            <button type="button" onClick={addNote} disabled={busy || !note.trim()} className="btn-primary shrink-0 text-[11px]">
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
    </Modal>
  );
}
