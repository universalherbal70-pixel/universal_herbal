"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, UserRound } from "lucide-react";
import { leadStatuses, leadStatus } from "@/lib/lead-status";
import type { Lead, LeadDetails } from "@herbal/types";
import { leadSchema } from "@herbal/validations";
import { AddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";

const industries = ["Healthcare", "Pharmaceuticals", "Wellness", "Retail", "Wholesale", "Manufacturing", "Distribution", "Other"];
const schemaFields: Record<string, string> = { name: "fullName", city: "address-city" };
const invalidControlStyle = "[&_[aria-invalid=true]]:border-clay [&_[aria-invalid=true]]:bg-clay/5";

function formErrors(form: HTMLFormElement) {
  const errors: Record<string, string> = {};
  for (const control of Array.from(form.elements)) {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)) continue;
    if (control.willValidate && !control.validity.valid) errors[control.name] = control.validationMessage;
  }
  return errors;
}

export function CreateLeadForm({ initial, onSaved }: { initial?: Lead; onSaved?: (lead: Lead) => void }) {
  const { user, state, addLead, updateLead } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const stage = useSearchParams().get("stage") ?? "new";
  const back = initial ? `/leads/${encodeURIComponent(initial.id)}` : "/deals";
  const selectedStage = initial ? leadStatus(initial.stage) : leadStatuses.find(item => item.id === stage)?.id ?? "new";
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || submitting.current) return;
    const form = event.currentTarget;
    setError("");
    const formData = new FormData(form);
    const read = (key: string) => String(formData.get(key) ?? "").trim();
    const optional = (key: string) => read(key) || undefined;
    const optionalNumber = (key: string) => optional(key) === undefined ? undefined : Number(read(key));
    const address = readAddress(read, "address");
    const company = read("company");
    const fullName = read("fullName");
    const invalid = formErrors(form);
    if (!company) invalid.company = "Enter the company name.";
    if (!fullName) invalid.fullName = "Enter the lead’s full name.";
    for (const key of ["phone", "mobile"]) {
      const phone = read(key);
      if (phone && (!/^\+?[0-9().\s-]+$/.test(phone) || phone.replace(/\D/g, "").length < 8)) {
        invalid[key] = "Enter a number with at least 8 digits.";
      }
    }
    const parsed = leadSchema.safeParse({
      name: fullName,
      company,
      email: read("email"),
      phone: read("phone"),
      stage: initial && read("stage") === selectedStage ? initial.stage : read("stage"),
      source: read("source"),
      value: Number(read("value")),
      probability: optionalNumber("probability") ?? (initial ? null : 20),
      city: address.city,
      notes: initial ? read("notes") : optional("notes"),
      tags: initial ? read("tags").split(",").map((tag) => tag.trim()).filter(Boolean) : [],
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const name = String(issue.path[0]);
        const field = schemaFields[name] ?? name;
        invalid[field] ??= issue.message;
      }
    }
    const website = optional("website");
    if (website && !/^https?:\/\//i.test(website)) {
      invalid.website = "Enter a website starting with https:// or http://.";
    }
    setErrors(invalid);
    if (Object.keys(invalid).length || !parsed.success) {
      const firstInvalid = Array.from(form.elements).find((element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
        (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) &&
        Object.hasOwn(invalid, element.name),
      );
      if (firstInvalid) requestAnimationFrame(() => {
        firstInvalid.scrollIntoView({ block: "center" });
        firstInvalid.focus({ preventScroll: true });
      });
      return;
    }
    const detail = initial ? read : optional;
    const details: LeadDetails = {
      salutation: detail("salutation"),
      title: detail("title"),
      mobile: detail("mobile"),
      website: detail("website"),
      industry: detail("industry"),
      address: initial || Object.values(address).some((value) => value !== undefined && value !== "") ? address : undefined,
    };
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      if (initial) {
        const updated = await updateLead(initial.id, {
          ...parsed.data, details, ownerId: read("ownerId"),
          ...(read("closeDate") !== initial.expectedCloseAt.slice(0, 10)
            ? { expectedCloseAt: new Date(read("closeDate")).toISOString() } : {}),
        });
        toast({ title: "Lead updated", description: updated.name, tone: "success" });
        onSaved?.(updated);
        router.replace(back);
        return;
      }
      const lead = await addLead({
        ...parsed.data,
        ownerId: optional("ownerId"),
        details,
      });
      toast({ title: "Lead created successfully", description: lead.name, tone: "success" });
      router.replace("/deals");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the lead.");
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      className={`space-y-5 ${invalidControlStyle}`}
      onSubmit={(event) => void save(event)}
      onInput={(event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement)) return;
        if (!errors[input.name]) return;
        setErrors((previous) => {
          const next = { ...previous };
          delete next[input.name];
          return next;
        });
      }}
    >
      <div className="flex items-start gap-3">
        <Link href={back} aria-label={initial ? "Back to lead" : "Back to Deals"} className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow="Sales / Deals" title={initial ? "Edit Lead" : "Create Lead"} />
      </div>
      {Object.keys(errors).length ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">Check the highlighted fields before saving.</p> : null}
      <section aria-labelledby="lead-information" className="card p-5 sm:p-6">
        <h2 id="lead-information" className="mb-1 flex items-center gap-2 text-lg font-bold text-ink"><UserRound aria-hidden="true" className="size-5 text-emerald" /> Lead information</h2>
        <p className="mb-5 text-sm text-muted">Fields marked * are required.</p>
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          <Field label="Lead owner" error={errors.ownerId}>
            <select name="ownerId" defaultValue={initial?.ownerId} className="select">
              <option value="">{initial ? "Unassigned" : user?.name ?? "Current user"}</option>
              {initial && user && <option value={user.id}>{user.name}</option>}
              {initial?.ownerId && initial.ownerId !== user?.id && !state.insights.team.some(({ id }) => id === initial.ownerId) &&
                <option value={initial.ownerId}>{initial.ownerName ?? "Current owner"}</option>}
              {user?.role === "admin" ? state.insights.team.filter(({ id }) => id !== user.id).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              )) : null}
            </select>
          </Field>
          <Field label="Company *" error={errors.company}><input name="company" defaultValue={initial?.company} className="input" autoComplete="organization" required /></Field>
          <Field label="Salutation" error={errors.salutation}><select name="salutation" defaultValue={initial?.details?.salutation} className="select"><option value="">None</option>{["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."].map((label) => <option key={label}>{label}</option>)}</select></Field>
          <Field label="Full name *" error={errors.fullName}><input name="fullName" defaultValue={initial?.name} className="input" maxLength={200} autoComplete="name" required /></Field>
          <Field label="Title" error={errors.title}><input name="title" defaultValue={initial?.details?.title} className="input" maxLength={120} /></Field>
          <Field label="Email" error={errors.email}><input name="email" defaultValue={initial?.email} className="input" type="email" autoComplete="email" /></Field>
          <Field label="Phone" error={errors.phone}><input name="phone" defaultValue={initial?.phone} className="input" type="tel" minLength={8} maxLength={40} /></Field>
          <Field label="Mobile" error={errors.mobile}><input name="mobile" defaultValue={initial?.details?.mobile} className="input" type="tel" maxLength={40} /></Field>
          <Field label="Website" error={errors.website}><input name="website" defaultValue={initial?.details?.website} className="input" type="url" placeholder="https://example.com" /></Field>
          <Field label="Lead source" error={errors.source}><select name="source" className="select" defaultValue={initial?.source ?? "unknown"}>
            {Object.entries(leadSourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Lead status" error={errors.stage}><select name="stage" className="select" defaultValue={selectedStage}>
            {leadStatuses.map(({ id: value, label }) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Industry" error={errors.industry}><select name="industry" defaultValue={initial?.details?.industry} className="select"><option value="">None</option>{initial?.details?.industry && !industries.includes(initial.details.industry) && <option>{initial.details.industry}</option>}{industries.map((label) => <option key={label}>{label}</option>)}</select></Field>
          {initial && <>
            <Field label="Estimated value" error={errors.value}><input className="input" type="number" name="value" min={0} defaultValue={initial.value} required /></Field>
            <Field label="Win probability (%)" error={errors.probability}><input className="input" type="number" name="probability" min={0} max={100} defaultValue={initial.probability ?? ""} /></Field>
            <Field label="Expected close date" error={errors.closeDate}><input className="input" type="date" name="closeDate" required defaultValue={initial.expectedCloseAt.slice(0, 10)} /></Field>
            <Field label="Tags (comma separated)"><input className="input" name="tags" defaultValue={initial.tags.join(", ")} /></Field>
          </>}
        </div>
      </section>
      <section aria-labelledby="lead-address" className="card p-5 sm:p-6">
        <h2 id="lead-address" className="mb-4 text-lg font-bold text-ink">Address information</h2>
        <div className="max-w-xl"><AddressFields variant="address" label="Address" clearable defaultValues={initial && { ...initial.details?.address, city: initial.details?.address?.city || initial.city }} showCoordinates={false} errors={errors} /></div>
      </section>
      <section aria-labelledby="lead-notes" className="card p-5 sm:p-6">
        <h2 id="lead-notes" className="mb-4 text-lg font-bold text-ink">Notes</h2>
        <Field label="Notes" error={errors.notes}><textarea name="notes" defaultValue={initial?.notes} className="textarea" maxLength={600} /></Field>
      </section>
      {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">{error}</p> : null}
      <div className="flex justify-end gap-2">
        {initial && <Link href={back} className="btn-secondary">Cancel</Link>}
        <button type="submit" className="btn-primary" disabled={saving || !user}>
          {saving ? "Saving..." : initial ? "Save changes" : "Create Lead"}
        </button>
      </div>
    </form>
  );
}
