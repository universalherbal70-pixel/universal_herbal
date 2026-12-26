"use client";

import { useState, type FormEvent } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { customerTypeLabels, customerTypes, type Customer, type BusinessAccount, type CustomerContactDetails, type LeadSource } from "@herbal/types";
import { customerSchema } from "@herbal/validations";
import { AddressFields, copyAddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { useToast } from "@/components/ui/toast";
import { useCrm, type AddCustomerInput } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";

export function readContact(read: (key: string) => string, company: BusinessAccount | undefined, directory: BusinessAccount[]): AddCustomerInput {
    const mailing = readAddress(read, "mailing");
    const other = readAddress(read, "other");
    const parsed = customerSchema.safeParse({
      name: read("name"),
      company: read("company") || undefined,
      website: read("website") || undefined,
      email: read("email"),
      phone: read("phone"),
      type: read("type"),
      status: read("status"),
      city: mailing.city,
      state: mailing.state,
      tags: read("tags").split(",").map((tag) => tag.trim()).filter(Boolean),
      notes: read("notes") || undefined,
    });
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the contact details.");

    const contactDetails: CustomerContactDetails = {
      firstName: read("firstName") || undefined,
      lastName: read("lastName") || undefined,
      salutation: read("salutation") || undefined,
      leadSource: (read("leadSource") as LeadSource) || undefined,
      title: read("title") || undefined,
      department: read("department") || undefined,
      otherPhone: read("otherPhone") || undefined,
      mobile: read("mobile") || undefined,
      dateOfBirth: read("dateOfBirth") || undefined,
      mailingBuilding: mailing.building,
      otherAddress: Object.values(other).some((value) => value !== undefined && value !== "") ? other : undefined,
    };
    const matches = directory.filter(row => row.name.trim().toLowerCase() === read("company").toLowerCase());
    if (!company && matches.length > 1) {
      throw new Error("Several companies have this name. Open the correct company and add the contact there.");
    }
    return {
      linkCompanyId: company?.id ?? matches[0]?.id,
      ...parsed.data,
      ownerId: read("ownerId") || undefined,
      line1: mailing.line1,
      postalCode: mailing.postalCode,
      country: mailing.country,
      contactDetails,
    };
}

export function contactChanges(original: FormData, data: FormData): Partial<AddCustomerInput> {
  const values: Record<string, unknown> = {};
  const details: Record<string, unknown> = {};
  const other: Record<string, string> = {};
  for (const [key, raw] of data) {
    if (raw === original.get(key)) continue;
    const value = String(raw).trim();
    if (key.startsWith("other-")) other[key.slice(6)] = value;
    else if (key === "mailing-building") details.mailingBuilding = value || null;
    else if (key.startsWith("mailing-")) values[key.slice(8)] = value;
    else if (["firstName","lastName","salutation","leadSource","title","department","otherPhone","mobile","dateOfBirth"].includes(key)) {
      details[key] = value || null;
    } else if (key === "tags") values.tags = value.split(",").map(item => item.trim()).filter(Boolean);
    else values[key] = value;
  }
  const parsed = customerSchema.partial().safeParse(values);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the contact details.");
  if (Object.keys(other).length) details.otherAddress = other;
  return {
    ...values,
    ...(Object.keys(details).length ? { contactDetails: details } : {}),
  };
}

function syncName(event: FormEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const form = input.form!;
  const first = form.elements.namedItem("firstName") as HTMLInputElement;
  const last = form.elements.namedItem("lastName") as HTMLInputElement;
  const full = form.elements.namedItem("name") as HTMLInputElement;
  if (input === full) {
    const [given, ...rest] = full.value.trim().split(/\s+/);
    first.value = given.length <= 100 ? given : "";
    const surname = rest.join(" ");
    last.value = surname.length <= 100 ? surname : "";
  } else {
    full.value = [first.value.trim(), last.value.trim()].filter(Boolean).join(" ");
  }
}

export function ContactFields({ company, initialCompany, directory, started, editing }: {
  editing?: Customer;
  company?: BusinessAccount; initialCompany?: string; directory: BusinessAccount[]; started: boolean;
}) {
  const { user, state } = useCrm();
  const { toast } = useToast();
  const details = editing?.contactDetails;
  const [first, ...last] = editing?.name.split(/\s+/) ?? [];
  const split = !details?.firstName && !details?.lastName;
  const team = state.insights.team.filter(member => member.id !== user?.id);
  const companies = [...new Set([...directory.map(row => row.name), ...state.customers.flatMap(row => row.company?.trim() ? [row.company.trim()] : [])])].sort();
  const [edit, setEdit] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const groups = ["First and last names", "Other address", "Notes and tags"];
  const otherHidden = hidden.includes("Other address");
  return <div className="space-y-4 [&_.input]:h-[52px] [&_.select]:h-[52px] [&_.input]:rounded-lg [&_.select]:rounded-lg [&_.input]:border-neutral-500 [&_.select]:border-neutral-500 [&_.label]:text-base [&_.label]:font-semibold [&_.label]:text-neutral-800">
    <div className="text-right">
      <button type="button" className="inline-flex items-center gap-2 font-semibold text-blue-700" aria-expanded={edit}
        onClick={() => setEdit(!edit)}>{edit ? "Done" : "Edit this form"} <ExternalLink size={16} /></button>
    </div>
    {edit && <fieldset className="grid gap-2 rounded-xl border border-line p-4 sm:grid-cols-2">
      <legend>Optional fields for this session</legend>
      {groups.map(label => <label key={label} className="flex items-center gap-2">
        <input type="checkbox" checked={!hidden.includes(label)} onChange={event =>
          setHidden(event.target.checked ? hidden.filter(item => item !== label) : [...hidden, label])} />{label}
      </label>)}
    </fieldset>}
    <Field label="Email *"><input name="email" defaultValue={editing?.email} type="email" className="input" autoComplete="email" required /></Field>
    <fieldset hidden={hidden.includes(groups[0])} className="space-y-4">
      <Field label="First name"><input name="firstName" defaultValue={split ? first : details?.firstName} className="input" autoComplete="given-name" maxLength={100} onInput={syncName} /></Field>
      <Field label="Last name"><input name="lastName" defaultValue={split ? last.join(" ") : details?.lastName} className="input" autoComplete="family-name" maxLength={100} onInput={syncName} /></Field>
    </fieldset>
    <Field label="Full name *"><input name="name" defaultValue={editing?.name} minLength={2} maxLength={201} className="input" required autoComplete="name" onInput={syncName} /></Field>
    <div className="relative">
      <fieldset disabled={!started} className="min-w-0 space-y-4 disabled:opacity-20">
            <Field label="Contact owner">
              <select name="ownerId" className="select" defaultValue={editing?.ownerId ?? ""}>
                <option value={editing ? user?.id : ""}>{user?.name ?? "Current user"}</option>
                {editing?.ownerId && editing.ownerId !== user?.id && !team.some(row => row.id === editing.ownerId) &&
                  <option value={editing.ownerId}>{editing.ownerName ?? "Current owner"}</option>}
                {user?.role === "admin" ? team.map((member) => <option key={member.id} value={member.id}>{member.name}</option>) : null}
              </select>
            </Field>
            <Field label="Lead source"><select name="leadSource" defaultValue={details?.leadSource} className="select"><option value="">None</option>{Object.entries(leadSourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Salutation"><select name="salutation" defaultValue={details?.salutation} className="select"><option value="">None</option>{["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."].map((item) => <option key={item}>{item}</option>)}</select></Field>
            <Field label="Company name"><input name="company" defaultValue={editing?.company ?? company?.name ?? initialCompany} readOnly={Boolean(company)} list="customer-account-options" className="input" autoComplete="organization" /><datalist id="customer-account-options">{companies.map((company) => <option key={company} value={company} />)}</datalist></Field>
            <Field label="Job title"><input name="title" defaultValue={details?.title} maxLength={120} className="input" autoComplete="organization-title" /></Field>
            <Field label="Phone *"><input name="phone" defaultValue={editing?.phone} type="tel" className="input" autoComplete="tel" required minLength={8} /></Field>
            <Field label="Department"><input name="department" defaultValue={details?.department} maxLength={120} className="input" /></Field>
            {[
              ["otherPhone", "Other phone"], ["mobile", "Mobile"],
            ].map(([name, label]) => <Field key={name} label={label}><input name={name} defaultValue={name === "otherPhone" ? details?.otherPhone : details?.mobile} type="tel" maxLength={40} className="input" /></Field>)}
            <Field label="Date of birth"><input name="dateOfBirth" defaultValue={details?.dateOfBirth} type="date" className="input" /></Field>
            <Field label="Website"><input name="website" defaultValue={editing?.website} type="url" className="input" placeholder="https://example.com" /></Field>
            <Field label="Customer type">
              <select name="type" className="select" defaultValue={editing?.type ?? "retail"}>
                {customerTypes.map((type) => <option key={type} value={type}>{customerTypeLabels[type]}</option>)}
              </select>
            </Field>
            <Field label="Status"><select name="status" defaultValue={editing?.status} className="select"><option value="new">New</option><option value="active">Active</option><option value="vip">VIP</option><option value="at-risk">At risk</option><option value="inactive">Inactive</option></select></Field>
        <h3 className="border-t border-line pt-5 text-lg font-semibold">Address information</h3>
        <AddressFields variant="mailing" label="Mailing address" primary showCoordinates={false}
          defaultValues={editing ? { ...editing.address, building: details?.mailingBuilding } : { city: company?.billingAddress?.city, state: company?.billingAddress?.state, country: company?.billingAddress?.country }} />
        <fieldset disabled={otherHidden} hidden={otherHidden} className="space-y-4">
          <button type="button" className="inline-flex items-center gap-2 font-semibold text-blue-700"
            onClick={event => { copyAddressFields(event.currentTarget.form!, "mailing", "other"); toast({ title: "Mailing address copied" }); }}>
            <Copy size={16} /> Copy to other address
          </button>
          <AddressFields variant="other" label="Other address" defaultValues={details?.otherAddress} showCoordinates={false} />
        </fieldset>
        <fieldset hidden={hidden.includes(groups[2])} disabled={hidden.includes(groups[2])} className="space-y-4">
          <legend className="text-lg font-semibold">Notes and tags</legend>
          <Field label="Tags"><input name="tags" defaultValue={editing?.tags?.join(", ")} className="input" placeholder="Separate tags with commas" /></Field>
          <Field label="Notes"><textarea name="notes" defaultValue={editing?.notes} maxLength={600} className="textarea" /></Field>
        </fieldset>
      </fieldset>
      {!started && <p className="pointer-events-none absolute inset-x-0 top-16 mx-auto max-w-sm text-center text-lg font-medium text-neutral-600">
        Start by entering the contact&apos;s name, email, or both.</p>}
    </div>
  </div>;
}
