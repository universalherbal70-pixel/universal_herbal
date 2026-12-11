"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, UserRound } from "lucide-react";
import { leadStageLabels } from "@herbal/shared";
import type { LeadDetails, LeadStage } from "@herbal/types";
import { leadSchema } from "@herbal/validations";
import { AddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import { LeadInventoryLookup } from "@/components/leads/lead-inventory-lookup";
import { notificationsChanged } from "@/lib/api";
import { leadSourceLabels } from "@/lib/lead-sources";

const industries = ["Healthcare", "Pharmaceuticals", "Wellness", "Retail", "Wholesale", "Manufacturing", "Distribution", "Other"];
const schemaFields: Record<string, string> = { name: "lastName", city: "address-city" };
const invalidControlStyle = "[&_[aria-invalid=true]]:border-clay [&_[aria-invalid=true]]:bg-clay/5";

function formErrors(form: HTMLFormElement) {
  const errors: Record<string, string> = {};
  for (const control of Array.from(form.elements)) {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)) continue;
    if (control.willValidate && !control.validity.valid) errors[control.name] = control.validationMessage;
  }
  return errors;
}

export function CreateLeadForm() {
  const { user, state, addLead } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const stage = useSearchParams().get("stage") ?? "new";
  const selectedStage = Object.hasOwn(leadStageLabels, stage) ? stage as LeadStage : "new";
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
    const lastName = read("lastName");
    const invalid = formErrors(form);
    if (optional("requestedQuantity") && !optional("requestedItem")) invalid.requestedItem = "Enter the requested item.";
    if (!company) invalid.company = "Enter the company name.";
    if (!lastName) invalid.lastName = "Enter the lead’s last name.";
    for (const key of ["phone", "mobile", "fax"]) {
      const phone = read(key);
      if (phone && (!/^\+?[0-9().\s-]+$/.test(phone) || phone.replace(/\D/g, "").length < 8)) {
        invalid[key] = "Enter a number with at least 8 digits.";
      }
    }
    const parsed = leadSchema.safeParse({
      name: [read("firstName"), lastName].filter(Boolean).join(" "),
      company,
      email: read("email"),
      phone: read("phone"),
      stage: read("stage"),
      source: read("source"),
      value: Number(read("value")),
      probability: optionalNumber("probability") ?? 20,
      city: address.city,
      notes: optional("notes"),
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
    const details: LeadDetails = {
      requestedItem: optional("requestedItem"),
      requestedProductId: optional("requestedProductId"),
      requestedQuantity: optionalNumber("requestedQuantity"),
      salutation: optional("salutation"),
      firstName: optional("firstName"),
      lastName,
      title: optional("title"),
      fax: optional("fax"),
      mobile: optional("mobile"),
      website,
      industry: optional("industry"),
      employees: optionalNumber("employees"),
      annualRevenue: optionalNumber("annualRevenue"),
      rating: optional("rating"),
      emailOptOut: formData.has("emailOptOut"),
      skypeId: optional("skypeId"),
      secondaryEmail: optional("secondaryEmail"),
      address: Object.values(address).some((value) => value !== undefined && value !== "") ? address : undefined,
    };
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const lead = await addLead({
        ...parsed.data,
        ownerId: optional("ownerId"),
        details,
      });
      if (details.requestedItem) window.dispatchEvent(new Event(notificationsChanged));
      toast({ title: "Lead created successfully", description: lead.name, tone: "success" });
      router.replace("/leads");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the lead.");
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
        <Link href="/leads" aria-label="Back to Leads" className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow="Sales / Leads" title="Create Lead" />
      </div>
      {Object.keys(errors).length ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">Check the highlighted fields before saving.</p> : null}
      <section aria-labelledby="lead-information" className="card p-5 sm:p-6">
        <h2 id="lead-information" className="mb-1 flex items-center gap-2 text-lg font-bold text-ink"><UserRound aria-hidden="true" className="size-5 text-emerald" /> Lead information</h2>
        <p className="mb-5 text-sm text-muted">Fields marked * are required.</p>
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          <Field label="Lead owner" error={errors.ownerId}>
            <select name="ownerId" className="select">
              <option value="">{user?.name ?? "Current user"}</option>
              {user?.role === "admin" ? state.insights.team.filter(({ id }) => id !== user.id).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              )) : null}
            </select>
          </Field>
          <Field label="Company *" error={errors.company}><input name="company" className="input" autoComplete="organization" required /></Field>
          <div className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-2">
            <Field label="Salutation" error={errors.salutation}><select name="salutation" className="select"><option value="">None</option>{["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."].map((label) => <option key={label}>{label}</option>)}</select></Field>
            <Field label="First name" error={errors.firstName}><input name="firstName" className="input" maxLength={100} autoComplete="given-name" /></Field>
          </div>
          <Field label="Last name *" error={errors.lastName}><input name="lastName" className="input" maxLength={100} autoComplete="family-name" required /></Field>
          <Field label="Title" error={errors.title}><input name="title" className="input" maxLength={120} /></Field>
          <Field label="Email" error={errors.email}><input name="email" className="input" type="email" autoComplete="email" /></Field>
          <Field label="Phone" error={errors.phone}><input name="phone" className="input" type="tel" minLength={8} maxLength={40} /></Field>
          <Field label="Fax" error={errors.fax}><input name="fax" className="input" type="tel" maxLength={40} /></Field>
          <Field label="Mobile" error={errors.mobile}><input name="mobile" className="input" type="tel" maxLength={40} /></Field>
          <Field label="Website" error={errors.website}><input name="website" className="input" type="url" placeholder="https://example.com" /></Field>
          <Field label="Lead source" error={errors.source}><select name="source" className="select" defaultValue="unknown">
            {Object.entries(leadSourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Lead status" error={errors.stage}><select name="stage" className="select" defaultValue={selectedStage}>
            {Object.entries(leadStageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Industry" error={errors.industry}><select name="industry" className="select"><option value="">None</option>{industries.map((label) => <option key={label}>{label}</option>)}</select></Field>
          <Field label="Number of employees" error={errors.employees}><input name="employees" className="input" type="number" min={0} max={2147483647} step={1} /></Field>
          <Field label="Annual revenue (INR)" error={errors.annualRevenue}><input name="annualRevenue" className="input" type="number" min={0} max={999999999999999} step="0.01" /></Field>
          <Field label="Rating" error={errors.rating}><select name="rating" className="select"><option value="">None</option>{["Hot", "Warm", "Cold"].map((label) => <option key={label}>{label}</option>)}</select></Field>
          <label className="flex items-center gap-2 self-center text-sm font-semibold text-ink"><input name="emailOptOut" type="checkbox" className="size-4 accent-forest" /> Email opt out</label>
          <Field label="Skype ID" error={errors.skypeId}><input name="skypeId" className="input" maxLength={120} /></Field>
          <Field label="Secondary email" error={errors.secondaryEmail}><input name="secondaryEmail" className="input" type="email" /></Field>
        </div>
      </section>
      <section aria-labelledby="lead-address" className="card p-5 sm:p-6">
        <h2 id="lead-address" className="mb-4 text-lg font-bold text-ink">Address information</h2>
        <div className="max-w-xl"><AddressFields variant="address" label="Address" clearable errors={errors} /></div>
      </section>
      <section aria-labelledby="lead-opportunity" className="card space-y-4 p-5 sm:p-6">
        <h2 id="lead-opportunity" className="text-lg font-bold text-ink">Opportunity details</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Estimated deal value (INR)" error={errors.value}><input name="value" className="input" type="number" min={0} max={2147483647} step={1} /></Field>
          <Field label="Win probability (%)" error={errors.probability}><input name="probability" className="input" type="number" min={0} max={100} step={1} defaultValue={20} /></Field>
        </div>
        <LeadInventoryLookup errors={errors} products={state.products} />
        <Field label="Notes" error={errors.notes}><textarea name="notes" className="textarea" maxLength={600} /></Field>
      </section>
      {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">{error}</p> : null}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving || !user}>
          {saving ? "Creating…" : "Create Lead"}
        </button>
      </div>
    </form>
  );
}
