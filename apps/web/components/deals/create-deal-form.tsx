"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { DealDetails, Lead, LeadSource, LeadStage } from "@herbal/types";
import { Field } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { associateDeal, createDeal, editDeal, listBusinessAccounts } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { dealFormStages, defaultDealFormStage, dealTypeLabels } from "@/lib/deals";
import { leadSourceLabels } from "@/lib/lead-sources";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function CreateDealForm({ initial, onClose }: { initial?: Lead; onClose?: (record: Lead) => void }) {
  const { user, state, hydrated, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const requestedStage = params.get("stage");
  const companyId = initial ? null : params.get("companyId");
  const back = companyId ? `/accounts/${encodeURIComponent(companyId)}` : "/deals";
  const submitting = useRef(false);
  const [stage, setStage] = useState<LeadStage>(initial?.stage ?? defaultDealFormStage(requestedStage));
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>();
  const [value, setValue] = useState(initial?.value.toString() ?? "");
  const [probability, setProbability] = useState(initial?.probability?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listBusinessAccounts().then(({ data }) => {
      if (current) setAccounts(data);
    }).catch(() => {
      if (current) setAccounts([]);
    });
    return () => { current = false; };
  }, [user?.id]);

  const customerId = initial || companyId ? null : params.get("customerId");
  const customer = state.customers.find(row => row.id === customerId);
  if (customerId && !hydrated) return <p role="status">Loading contact...</p>;
  if (customerId && !customer) return <p role="alert">Contact unavailable.</p>;
  const selectedCompany = accounts?.find((account) => account.id === companyId);
  if (companyId && !accounts) return <p role="status">Loading company...</p>;
  if (companyId && !selectedCompany) return <p role="alert">Company unavailable. <Link href="/accounts" className="underline">Back to Companies</Link></p>;
  const accountNames = [...new Set([...(accounts ?? []).map(({ name }) => name), ...state.customers.flatMap(({ company }) => company?.trim() ? [company.trim()] : [])])]
    .sort((a, b) => a.localeCompare(b));
  const contactNames = [...new Set(state.customers.filter((contact) => !selectedCompany || contact.company?.trim().toLowerCase() === selectedCompany.name.trim().toLowerCase()).map(({ name }) => name))].sort((a, b) => a.localeCompare(b));
  const expectedRevenue = probability === "" ? undefined : Number(value) * Number(probability) / 100;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !user) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    const optional = (name: string) => read(name) || undefined;
    const invalid: Record<string, string> = {};
    for (const control of Array.from(form.elements)) {
      if (control instanceof HTMLInputElement && !control.validity.valid) invalid[control.name] = control.validationMessage;
    }
    const name = read("name");
    const company = read("company");
    const expectedCloseAt = read("expectedCloseAt");
    const selectedStage = dealFormStages.find(({ id }) => id === read("stage"))?.id;
    if (name.length < 2) invalid.name = "Enter a deal name with at least two characters.";
    if (!company && initial?.company) invalid.company = "Enter or choose a company name.";
    if (!expectedCloseAt) invalid.expectedCloseAt = "Choose a closing date.";
    if (!selectedStage) invalid.stage = "Choose a deal stage.";
    setErrors(invalid);
    setError("");
    if (Object.keys(invalid).length || !selectedStage) {
      const first = Object.keys(invalid)[0];
      const control = form.elements.namedItem(first);
      if (control instanceof HTMLElement) requestAnimationFrame(() => control.focus());
      return;
    }

    submitting.current = true;
    setSaving(true);
    try {
      const input = {
        name,
        company,
        stage: selectedStage,
        source: read("source") as LeadSource,
        value: Number(value),
        probability: probability === "" ? null : Number(probability),
        expectedCloseAt,
        ownerId: initial && read("ownerId") === initial.ownerId ? undefined : optional("ownerId"),
        notes: read("description"),
        details: {
          deal: {
            priority: initial?.details?.deal?.priority,
            contactTimeline: initial?.details?.deal?.contactTimeline,
            companyTimeline: initial?.details?.deal?.companyTimeline,
            type: optional("type") as DealDetails["type"],
            nextStep: optional("nextStep"),
            campaignSource: optional("campaignSource"),
            contactName: optional("contactName"),
          },
        },
      };
      const deal = initial ? await editDeal(initial.id, input) : await createDeal(input);
      if (customer && input.details.deal.contactName === customer.name) {
        try {
          await associateDeal(deal.id, "deal", "contact", customer.id);
        } catch {
          toast({ title: "Deal created, but the contact could not be linked", tone: "error" });
          void reloadWorkspace();
          router.replace("/deals/" + deal.id);
          return;
        }
      }
      toast({ title: initial ? "Deal updated" : "Deal created successfully", description: deal.name, tone: "success" });
      void reloadWorkspace();
      if (onClose) return onClose(deal);
      router.replace(companyId ? `${back}?deals=all` : back);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the deal.");
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void save(event)} className="space-y-5 [&_[aria-invalid=true]]:border-clay">
      <div className="flex items-start gap-3">
        {initial && onClose ? <button type="button" className="icon-btn" aria-label="Cancel edit" onClick={() => onClose(initial)}><ArrowLeft className="size-4" /></button> : <Link href={back} aria-label={companyId ? "Back to company" : "Back to Deals"} className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>}
        <PageHeader eyebrow="Sales / Deals" title={initial ? "Edit Deal" : "Create Deal"} />
      </div>
      <section aria-labelledby="deal-information" className="card p-5 sm:p-6">
        <h2 id="deal-information" className="text-lg font-bold text-ink">Deal information</h2>
        <p className="mb-5 mt-1 text-sm text-muted">Fields marked * are required.</p>
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          <Field label="Deal owner">
            <select name="ownerId" className="select" disabled={!!initial && user?.role !== "admin"} defaultValue={initial?.ownerId}>
              <option value="" disabled={!!initial?.ownerId}>{initial ? "Unassigned" : user?.name ?? "Current user"}</option>
              {initial && user && <option value={user.id}>{user.name}</option>}
              {initial?.ownerId && initial.ownerId !== user?.id && (user?.role !== "admin" || !state.insights.team.some(row => row.id === initial.ownerId)) &&
                <option value={initial.ownerId}>{initial.ownerName ?? "Current owner"}</option>}
              {user?.role === "admin" ? state.insights.team.filter(({ id }) => id !== user.id).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              )) : null}
            </select>
          </Field>
          <Field label="Deal value (INR)" error={errors.amount}>
            <input name="amount" className="input" type="number" min={0} max={2147483647} step={1} value={value} onChange={(event) => setValue(event.target.value)} />
          </Field>
          <Field label="Deal name *" error={errors.name}><input name="name" defaultValue={initial?.name} className="input" maxLength={160} required /></Field>
          <Field label="Closing date *" error={errors.expectedCloseAt}><input name="expectedCloseAt" defaultValue={initial?.expectedCloseAt.slice(0, 10)} type="date" className="input" max="9999-12-31" required /></Field>
          <Field label={initial?.company ? "Company name *" : "Company name"} error={errors.company}>
            <input name="company" defaultValue={initial?.company ?? selectedCompany?.name ?? customer?.company} readOnly={!!selectedCompany} list="deal-account-names" className="input" maxLength={160} required={!!initial?.company} />
          </Field>
          <Field label="Stage *" error={errors.stage}>
            <select name="stage" className="select" value={stage} onChange={(event) => setStage(event.target.value as LeadStage)}>
              {dealFormStages.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <Field label="Type">
            <select name="type" defaultValue={initial?.details?.deal?.type} className="select">
              <option value="">None</option>
              {Object.entries(dealTypeLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <Field label="Probability (%)" error={errors.probability}>
            <input name="probability" className="input" type="number" min={0} max={100} step={1} value={probability} onChange={(event) => setProbability(event.target.value)} />
          </Field>
          <Field label="Next step" error={errors.nextStep}><input name="nextStep" defaultValue={initial?.details?.deal?.nextStep} className="input" maxLength={240} /></Field>
          <Field label="Expected revenue"><input className="input bg-paper/70 tabular-nums" readOnly value={expectedRevenue === undefined ? "" : inr.format(expectedRevenue)} /></Field>
          <Field label="Source">
            <select name="source" className="select" defaultValue={initial?.source ?? "unknown"}>
              {Object.entries(leadSourceLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <Field label="Campaign source" error={errors.campaignSource}><input name="campaignSource" defaultValue={initial?.details?.deal?.campaignSource} className="input" maxLength={160} /></Field>
          <Field label="Contact name" error={errors.contactName}><input name="contactName" defaultValue={initial?.details?.deal?.contactName ?? customer?.name} list="deal-contact-names" className="input" maxLength={160} /></Field>
          <datalist id="deal-account-names">{accountNames.map((name) => <option key={name} value={name} />)}</datalist>
          <datalist id="deal-contact-names">{contactNames.map((name) => <option key={name} value={name} />)}</datalist>
        </div>
      </section>
      <section aria-labelledby="deal-description" className="card p-5 sm:p-6">
        <h2 id="deal-description" className="mb-4 text-lg font-bold text-ink">Description information</h2>
        <Field label="Description" error={errors.description}><textarea name="description" defaultValue={initial?.notes} className="textarea" maxLength={600} /></Field>
      </section>
      {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">{error}</p> : null}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving || !user}>{saving ? "Saving..." : initial ? "Save changes" : "Create Deal"}</button>
      </div>
    </form>
  );
}
