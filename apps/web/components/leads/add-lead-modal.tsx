"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { LeadSource, LeadStage } from "@herbal/types";
import { leadSchema } from "@herbal/validations";
import { leadStages } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";

interface AddLeadModalProps {
  open: boolean;
  onClose: () => void;
  defaultStage?: LeadStage;
}

const sources: Array<{ id: LeadSource; label: string }> = [
  { id: "website", label: "Website" },
  { id: "referral", label: "Referral" },
  { id: "instagram", label: "Instagram" },
  { id: "expo", label: "Ayurveda expo" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "cold-call", label: "Cold call" },
  { id: "marketplace", label: "Marketplace" },
];

export function AddLeadModal({ open, onClose, defaultStage = "new" }: AddLeadModalProps) {
  const { addLead } = useCrm();
  const { toast } = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = (formData: FormData) => {
    const input = {
      name: String(formData.get("name") ?? ""),
      company: String(formData.get("company") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      stage: String(formData.get("stage") ?? defaultStage) as LeadStage,
      source: String(formData.get("source") ?? "website") as LeadSource,
      value: Number(formData.get("value") ?? 0),
      probability: Number(formData.get("probability") ?? 20),
      city: String(formData.get("city") ?? ""),
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: String(formData.get("notes") ?? ""),
    };

    const parsed = leadSchema.safeParse(input);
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
    window.setTimeout(() => {
      addLead(parsed.data as Parameters<typeof addLead>[0]);
      setSaving(false);
      setErrors({});
      toast({
        title: "Lead planted",
        description: `${parsed.data.name} is now in your pipeline. Give them a warm welcome.`,
      });
      onClose();
    }, 450);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Plant a new lead"
      description="Every relationship starts as a small seed. Capture what you know."
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-lead-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save lead"}
          </button>
        </>
      }
    >
      <form id="add-lead-form" action={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" error={errors.name}>
            <input name="name" className="input" placeholder="Full name" autoFocus />
          </Field>
          <Field label="Company / clinic" error={errors.company}>
            <input name="company" className="input" placeholder="Company or clinic" />
          </Field>
          <Field label="Email" error={errors.email}>
            <input name="email" type="email" className="input" placeholder="name@company.com" />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input name="phone" className="input" placeholder="Phone number" />
          </Field>
          <Field label="City" error={errors.city}>
            <input name="city" className="input" placeholder="City" />
          </Field>
          <Field label="Source" error={errors.source}>
            <select name="source" className="select" defaultValue="website">
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Stage" error={errors.stage}>
            <select name="stage" className="select" defaultValue={defaultStage}>
              {leadStages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Deal value (₹)" error={errors.value}>
            <input name="value" type="number" min={0} step={1000} className="input" placeholder="Estimated value" />
          </Field>
          <Field label="Probability (%)" error={errors.probability}>
            <input name="probability" type="number" min={0} max={100} step={5} className="input" defaultValue={20} />
          </Field>
          <Field label="Tags" error={errors.tags}>
            <input name="tags" className="input" placeholder="Separate tags with commas" />
          </Field>
        </div>
        <Field label="Notes" error={errors.notes}>
          <textarea name="notes" className="textarea" placeholder="What did they ask for? What matters to them?" />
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
