"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Copy, UserRound } from "lucide-react";
import { customerTypeLabels, customerTypes, type CustomerContactDetails, type LeadSource } from "@herbal/types";
import { customerSchema } from "@herbal/validations";
import { AddressFields, copyAddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { useCrm, type AddCustomerInput } from "@/lib/crm-store";
import { getBusinessAccount } from "@/lib/api";
import { leadSourceLabels } from "@/lib/lead-sources";

export function CreateCustomerForm() {
  const companyId = useSearchParams().get("companyId");
  const [company, setCompany] = useState<{ id: string; name: string }>();
  const [failedId, setFailedId] = useState<string>();

  useEffect(() => {
    if (!companyId) return;
    let current = true;
    getBusinessAccount(companyId).then(
      (account) => { if (current) setCompany(account); },
      () => { if (current) setFailedId(companyId); },
    );
    return () => { current = false; };
  }, [companyId]);

  if (!companyId) return <ContactForm />;
  if (failedId === companyId) return (
    <div className="space-y-4">
      <p role="alert" className="text-clay">Could not load the selected company.</p>
      <Link className="btn-secondary" href="/accounts">Back to Companies</Link>
    </div>
  );
  if (company?.id !== companyId) return <p role="status">Loading company...</p>;
  return <ContactForm key={companyId} company={company} />;
}

function ContactForm({ company }: { company?: { id: string; name: string } }) {
  const back = company ? `/accounts/${encodeURIComponent(company.id)}` : "/customers";
  const { user, state, addCustomer } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const team = state.insights.team.filter((member) => member.id !== user?.id);
  const companies = [...new Set(state.customers.flatMap(({ company }) => company?.trim() ? [company.trim()] : []))]
    .sort((a, b) => a.localeCompare(b));

  function copyAddress() {
    if (!form.current) return;
    copyAddressFields(form.current, "mailing", "other");
    toast({ title: "Mailing address copied" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !user) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const mailing = readAddress(read, "mailing");
    const other = readAddress(read, "other");
    const firstName = read("firstName");
    const lastName = read("lastName");
    const parsed = customerSchema.safeParse({
      name: [firstName, lastName].filter(Boolean).join(" "),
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
    if (!lastName) {
      setError("Enter the customer's last name.");
      return;
    }
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the customer details.");
      return;
    }

    const contactDetails: CustomerContactDetails = {
      salutation: read("salutation") || undefined,
      firstName: firstName || undefined,
      lastName,
      leadSource: (read("leadSource") as LeadSource) || undefined,
      vendorName: read("vendorName") || undefined,
      title: read("title") || undefined,
      department: read("department") || undefined,
      otherPhone: read("otherPhone") || undefined,
      homePhone: read("homePhone") || undefined,
      mobile: read("mobile") || undefined,
      fax: read("fax") || undefined,
      assistant: read("assistant") || undefined,
      assistantPhone: read("assistantPhone") || undefined,
      dateOfBirth: read("dateOfBirth") || undefined,
      mailingBuilding: mailing.building,
      mailingLatitude: mailing.latitude,
      mailingLongitude: mailing.longitude,
      otherAddress: Object.values(other).some((value) => value !== undefined && value !== "") ? other : undefined,
    };
    const input: AddCustomerInput = {
      ...parsed.data,
      ownerId: read("ownerId") || undefined,
      line1: mailing.line1,
      postalCode: mailing.postalCode,
      country: mailing.country,
      contactDetails,
    };

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const customer = await addCustomer(input);
      toast({ title: "Contact created successfully", description: customer.name, tone: "success" });
      router.replace(company ? `${back}?contacts=all` : back);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the customer.");
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Link href={back} aria-label={company ? "Back to company" : "Back to Contacts"} className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow={company?.name ?? "Sales / Contacts"} title="Create Contact" />
      </div>
      <form ref={form} onSubmit={(event) => void save(event)} className="space-y-4">
        <section aria-labelledby="contact-information" className="card p-5 sm:p-6">
          <h2 id="contact-information" className="mb-5 flex items-center gap-2 text-lg font-bold text-ink"><UserRound aria-hidden="true" className="size-5 text-emerald" /> Contact information</h2>
          <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
            <Field label="Customer owner">
              <select name="ownerId" className="select" defaultValue="">
                <option value="">{user?.name ?? "Current user"}</option>
                {user?.role === "admin" ? team.map((member) => <option key={member.id} value={member.id}>{member.name}</option>) : null}
              </select>
            </Field>
            <Field label="Lead source"><select name="leadSource" className="select"><option value="">None</option>{Object.entries(leadSourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            <div className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-2">
              <Field label="Salutation"><select name="salutation" className="select"><option value="">None</option>{["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."].map((item) => <option key={item}>{item}</option>)}</select></Field>
              <Field label="First name"><input name="firstName" maxLength={100} className="input" autoComplete="given-name" /></Field>
            </div>
            <Field label="Last name *"><input name="lastName" maxLength={100} className="input" required autoComplete="family-name" /></Field>
            <Field label="Company name"><input name="company" defaultValue={company?.name} readOnly={Boolean(company)} list="customer-account-options" className="input" autoComplete="organization" /><datalist id="customer-account-options">{companies.map((company) => <option key={company} value={company} />)}</datalist></Field>
            <Field label="Vendor name"><input name="vendorName" maxLength={140} className="input" /></Field>
            <Field label="Email *"><input name="email" type="email" className="input" autoComplete="email" required /></Field>
            <Field label="Title"><input name="title" maxLength={120} className="input" autoComplete="organization-title" /></Field>
            <Field label="Phone *"><input name="phone" type="tel" className="input" autoComplete="tel" required minLength={8} /></Field>
            <Field label="Department"><input name="department" maxLength={120} className="input" /></Field>
            {[
              ["otherPhone", "Other phone"], ["homePhone", "Home phone"], ["mobile", "Mobile"],
              ["fax", "Fax"], ["assistantPhone", "Assistant phone"],
            ].map(([name, label]) => <Field key={name} label={label}><input name={name} type="tel" maxLength={40} className="input" /></Field>)}
            <Field label="Assistant"><input name="assistant" maxLength={120} className="input" /></Field>
            <Field label="Date of birth"><input name="dateOfBirth" type="date" className="input" /></Field>
            <Field label="Website"><input name="website" type="url" className="input" placeholder="https://example.com" /></Field>
            <Field label="Customer type">
              <select name="type" className="select" defaultValue="retail">
                {customerTypes.map((type) => <option key={type} value={type}>{customerTypeLabels[type]}</option>)}
              </select>
            </Field>
            <Field label="Status"><select name="status" className="select"><option value="new">New</option><option value="active">Active</option><option value="vip">VIP</option><option value="at-risk">At risk</option><option value="inactive">Inactive</option></select></Field>
          </div>
        </section>
        <section aria-labelledby="address-information" className="card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="address-information" className="text-lg font-bold text-ink">Address information</h2>
            <button type="button" className="btn-secondary" onClick={copyAddress}><Copy aria-hidden="true" className="size-4" /> Copy to other address</button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2"><AddressFields variant="mailing" label="Mailing address" primary /><AddressFields variant="other" label="Other address" /></div>
        </section>
        <section aria-labelledby="customer-notes" className="card space-y-3 p-5 sm:p-6">
          <h2 id="customer-notes" className="text-lg font-bold text-ink">Notes and tags</h2>
          <Field label="Tags"><input name="tags" className="input" placeholder="Separate tags with commas" /></Field>
          <Field label="Notes"><textarea name="notes" maxLength={600} className="textarea" /></Field>
        </section>
        {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm font-medium text-clay">{error}</p> : null}
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={saving || !user}>
            {saving ? "Creating…" : "Create Contact"}
          </button>
        </div>
      </form>
    </div>
  );
}
