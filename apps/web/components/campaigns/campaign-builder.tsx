"use client";

import { ApiOptions, useOptions } from "@/components/ui/api-options";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { brand } from "@herbal/config";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { campaignPath, saveCampaignDraft, type CampaignDraft } from "./campaign-drafts";

const steps = ["Setup", "Audience", "Content", "Schedule", "Review"];
const initialDraft = {
  name: "",
  channel: "",
  goal: "",
  budget: "",
  description: "",
  audience: "",
  content: "",
  schedule: "",
};

export function CampaignBuilder() {
  const router = useRouter();
  const { user } = useCrm();
  const [step, setStep] = useState(0);
  const channels = useOptions("campaignChannel");
  const goals = useOptions("campaignGoal");
  const [fields, setDraft] = useState(initialDraft);
  const draft = { ...fields, channel: fields.channel || channels[0]?.value || "", goal: fields.goal || goals[0]?.value || "" };
  const [owner, setOwner] = useState<string>();
  const [error, setError] = useState("");
  const selectedOwner = owner ?? user?.name ?? "";
  const nextStep = steps[step + 1];

  function update(field: keyof typeof initialDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (nextStep) {
      setStep(step + 1);
      return;
    }

    const campaign: Omit<CampaignDraft, "id"> = { ...draft, name: draft.name.trim(), owner: selectedOwner };
    try {
      saveCampaignDraft(campaign);
    } catch {
      setError("This browser could not save the draft. Your entries are still here.");
      return;
    }
    router.push(campaignPath);
  }

  const review = [
    ["Campaign name", draft.name],
    ["Channel", draft.channel],
    ["Goal", draft.goal],
    ["Budget", draft.budget && `${brand.currency} ${draft.budget}`],
    ["Owner", selectedOwner],
    ["Description", draft.description],
    ["Audience", draft.audience],
    ["Content", draft.content],
    ["Schedule", draft.schedule && draft.schedule.replace("T", " ")],
  ];

  return (
    <div className="space-y-7">
      <div className="flex items-center gap-3">
        <Link href={campaignPath} className="icon-btn shrink-0" aria-label="Back to Campaigns">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow="Sales / Builder" title="Campaign Builder" />
      </div>
      <ol aria-label="Campaign setup progress" className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-paper-deep sm:grid-cols-5">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined} className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold ${step === index ? "bg-emerald text-white" : "text-muted"}`}>
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-forest">{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <form onSubmit={submit} className="space-y-5">
        <div className="card space-y-5 p-5 sm:p-6">
          {step === 0 && (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <label>
                  <span className="label">Campaign name</span>
                  <input className="input" required pattern={String.raw`.*\S.*`} maxLength={120} placeholder="Spring Outreach 2026" value={draft.name} onChange={(event) => update("name", event.target.value)} />
                </label>
                <label>
                  <span className="label">Channel</span>
                  <select className="select" value={draft.channel} onChange={(event) => update("channel", event.target.value)}>
                    <ApiOptions group="campaignChannel" />
                  </select>
                </label>
              </div>
              <div className="grid gap-5 md:grid-cols-3">
                <label>
                  <span className="label">Goal</span>
                  <select className="select" value={draft.goal} onChange={(event) => update("goal", event.target.value)}>
                    <ApiOptions group="campaignGoal" />
                  </select>
                </label>
                <label>
                  <span className="label">Budget ({brand.currency})</span>
                  <input className="input" type="number" min="0" step="0.01" value={draft.budget} onChange={(event) => update("budget", event.target.value)} />
                </label>
                <label>
                  <span className="label">Owner</span>
                  <select className="select" value={selectedOwner} onChange={(event) => setOwner(event.target.value)}>
                    <option value="">Unassigned</option>
                    {user?.name && <option value={user.name}>{user.name}</option>}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label">Description</span>
                <textarea className="textarea" rows={4} value={draft.description} onChange={(event) => update("description", event.target.value)} />
              </label>
            </>
          )}
          {step === 1 && (
            <label className="block">
              <span className="label">Target audience</span>
              <textarea className="textarea" rows={4} value={draft.audience} onChange={(event) => update("audience", event.target.value)} />
            </label>
          )}
          {step === 2 && (
            <label className="block">
              <span className="label">Campaign content</span>
              <textarea className="textarea" rows={6} value={draft.content} onChange={(event) => update("content", event.target.value)} />
            </label>
          )}
          {step === 3 && (
            <label className="block max-w-sm">
              <span className="label">Planned start (optional)</span>
              <input className="input" type="datetime-local" value={draft.schedule} onChange={(event) => update("schedule", event.target.value)} />
            </label>
          )}
          {step === 4 && (
            <dl className="grid gap-5 sm:grid-cols-2">
              {review.map(([label, value]) => (
                <div key={label}>
                  <dt className="label">{label}</dt>
                  <dd className="text-sm break-words whitespace-pre-wrap text-ink">{value || "—"}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {error && <p role="alert" className="text-sm text-rose">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Link href={campaignPath} className="btn-ghost">Cancel</Link>
          {step > 0 && <button type="button" onClick={() => { setError(""); setStep(step - 1); }} className="btn-secondary">Back</button>}
          <button type="submit" className="btn-primary">{nextStep ? `Continue → ${nextStep}` : "Save draft"}</button>
        </div>
      </form>
    </div>
  );
}
