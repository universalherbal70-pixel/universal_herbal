"use client";

import { useState, type FormEvent } from "react";
import { Check, Loader2 } from "lucide-react";
import type { Lead, LeadSource, LeadStage } from "@herbal/types";
import { leadSchema } from "@herbal/validations";
import { leadStatuses as leadStages, leadStatus } from "@/lib/lead-status";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";

interface AddLeadModalProps {
  open: boolean;
  onClose: () => void;
  defaultStage?: LeadStage;
  lead?: Lead;
}

const editLeadSchema = leadSchema.partial();

const sources: Array<{ id: LeadSource; label: string }> = [
  { id: "unknown", label: "Unspecified" },
  { id: "website", label: "Website" },
  { id: "referral", label: "Referral" },
  { id: "instagram", label: "Instagram" },
  { id: "expo", label: "Trade exhibition" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "cold-call", label: "Cold call" },
  { id: "marketplace", label: "Marketplace" },
];

export function AddLeadModal({ open, onClose, defaultStage = "new", lead }: AddLeadModalProps) {
  const { addLead, updateLead, state } = useCrm();
  const { toast } = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    const input = {
      name: String(formData.get("name") ?? ""),
      company: String(formData.get("company") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      stage: String(formData.get("stage") ?? defaultStage) as LeadStage,
      source: String(formData.get("source") ?? "website") as LeadSource,
      value: Number(formData.get("value") ?? 0),
      probability: formData.get("probability") === "" ? null : Number(formData.get("probability") ?? 20),
      city: String(formData.get("city") ?? ""),
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: String(formData.get("notes") ?? ""),
    };

    const fields = lead
      ? Object.fromEntries(Object.entries(input).filter(([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(key === "probability" ? lead.probability : lead[key as keyof Lead] ?? ""),
        ))
      : input;
    const parsed = (lead ? editLeadSchema : leadSchema).safeParse(fields);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      if (lead) {
        const patch: Partial<Lead> = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => Object.hasOwn(fields, key)));
        const ownerId = String(formData.get("ownerId") ?? "");
        if (ownerId !== lead.ownerId) patch.ownerId = ownerId;
        if (Object.keys(patch).length) await updateLead(lead.id, patch);
      } else {
        await addLead(input);
      }
      setErrors({});
      toast({
        title: lead ? "Lead updated" : "Lead added",
        description: input.name,
      });
      onClose();
    } catch (caught) {
      setErrors({ form: caught instanceof Error ? caught.message : "Could not save the lead." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={lead ? "Edit lead" : "Add lead"}
      description={lead?.name}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-lead-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save lead"}
          </button>
        </>
      }
    >
      <form id="add-lead-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" error={errors.name}>
            <input name="name" className="input" placeholder="Full name" defaultValue={lead?.name} autoFocus />
          </Field>
          <Field label="Company / clinic" error={errors.company}>
            <input name="company" className="input" placeholder="Company or clinic" defaultValue={lead?.company} />
          </Field>
          <Field label="Email" error={errors.email}>
            <input name="email" type="email" className="input" placeholder="name@company.com" defaultValue={lead?.email} />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input name="phone" className="input" placeholder="Phone number" defaultValue={lead?.phone} />
          </Field>
          <Field label="City" error={errors.city}>
            <input name="city" className="input" placeholder="City" defaultValue={lead?.city} />
          </Field>
          <Field label="Source" error={errors.source}>
            <select name="source" className="select" defaultValue={lead?.source ?? "website"}>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Stage" error={errors.stage}>
            <select name="stage" className="select" defaultValue={leadStatus(lead?.stage ?? defaultStage)}>
              {leadStages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.label}
                </option>
              ))}
              {lead ? <option value="lost">Lost</option> : null}
            </select>
          </Field>
          {lead ? (
            <Field label="Assigned to">
              <select name="ownerId" className="select" defaultValue={lead.ownerId}>
                <option value="">Unassigned</option>
                {lead.ownerId && !state.insights.team.some((member) => member.id === lead.ownerId) ? (
                  <option value={lead.ownerId}>Current owner</option>
                ) : null}
                {state.insights.team.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Deal value (₹)" error={errors.value}>
            <input name="value" type="number" min={0} className="input" placeholder="Estimated value" defaultValue={lead?.value} />
          </Field>
          <Field label="Probability (%)" error={errors.probability}>
            <input name="probability" type="number" min={0} max={100} className="input" defaultValue={lead ? lead.probability ?? "" : 20} />
          </Field>
          <Field label="Tags" error={errors.tags}>
            <input name="tags" className="input" placeholder="Separate tags with commas" defaultValue={lead?.tags.join(", ")} />
          </Field>
        </div>
        <Field label="Notes" error={errors.notes}>
          <textarea name="notes" className="textarea" placeholder="Lead notes" defaultValue={lead?.notes} />
        </Field>
      </form>
    </Modal>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[10.5px] font-medium text-clay">{error}</span> : null}
    </label>
  );
}
