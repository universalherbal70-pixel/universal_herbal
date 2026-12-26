"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Copy } from "lucide-react";
import { customerTypeLabels, customerTypes, type BusinessAccount, type BusinessAccountInput, type CustomerType } from "@herbal/types";
import { AddressFields, copyAddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { associateDeal, createBusinessAccount, updateBusinessAccount } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

import { industries, ownershipTypes } from "./company-fields";

function OptionList({ name, options, defaultValue }: { name: string; options: string[]; defaultValue?: string }) {
  return (
    <select name={name} className="select" defaultValue={defaultValue ?? ""}>
      <option value="">None</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  );
}

export function CreateAccountForm({ account, dealId }: { account?: BusinessAccount; dealId?: string }) {
  const { user, state, reloadWorkspace } = useCrm();
  const back = account ? `/accounts/${account.id}` : dealId ? `/deals/${encodeURIComponent(dealId)}` : "/accounts";
  const backLabel = account ? "Back to Account" : dealId ? "Back to deal" : "Back to Accounts";
  const editing = Boolean(account);
  const { toast } = useToast();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const optional = (key: string) => read(key) || undefined;
    // Editing sends blank strings so the API can clear fields the admin emptied.
    const text = (key: string) => (editing ? read(key) : optional(key));
    const billing = { ...readAddress(read, "billing"), latitude: account?.billingAddress?.latitude, longitude: account?.billingAddress?.longitude };
    const shipping = { ...readAddress(read, "shipping"), latitude: account?.shippingAddress?.latitude, longitude: account?.shippingAddress?.longitude };
    const hasValues = (address: ReturnType<typeof readAddress>) => Object.values(address).some((value) => value !== undefined && value !== "");
    const name = read("name");
    if (!name) {
      setError("Enter the company name.");
      return;
    }
    const website = optional("website");
    if (website && !/^https?:\/\//i.test(website)) {
      setError("Enter a website starting with https:// or http://.");
      return;
    }
    const input: BusinessAccountInput = {
      name,
      ownerId: text("ownerId"),
      phone: text("phone"),
      site: text("site"),
      website: text("website"),
      email: text("email"),
      number: text("number"),
      type: (editing ? read("type") : optional("type")) as CustomerType | undefined,
      ownership: text("ownership"),
      industry: text("industry"),
      billingAddress: hasValues(billing) ? billing : undefined,
      shippingAddress: hasValues(shipping) ? shipping : undefined,
    };
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const saved = account
        ? await updateBusinessAccount(account.id, input)
        : await createBusinessAccount(input);
      if (!account && dealId) {
        try {
          await associateDeal(dealId, "deal", "company", saved.id);
          void reloadWorkspace();
        } catch {
          toast({ title: "Company created, but linking to the deal failed", description: saved.name, tone: "error" });
          router.replace(back);
          return;
        }
      }
      toast({ title: account ? "Account updated" : "Company created successfully", description: saved.name, tone: "success" });
      router.replace(back);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : account ? "Could not update the account." : "Could not create the account.");
      submitting.current = false;
      setSaving(false);
    }
  }

  const ownerOptions = user?.role === "admin" ? state.insights.team.filter(({ id }) => account || id !== user.id) : [];
  const missingOwner = Boolean(account?.ownerId && !ownerOptions.some(({ id }) => id === account.ownerId));

  return (
    <form ref={form} onSubmit={(event) => void save(event)} className="space-y-5">
      <div className="flex items-start gap-3">
        <Link href={back} aria-label={backLabel} title={backLabel} className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow="Sales / Accounts" title={account ? "Edit Account" : "Create Company"} />
      </div>
      <section aria-labelledby="account-information" className="card p-5 sm:p-6">
        <h2 id="account-information" className="mb-5 flex items-center gap-2 text-lg font-bold text-ink"><Building2 aria-hidden="true" className="size-5 text-emerald" /> Account information</h2>
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          <Field label="Account owner">
            <select name="ownerId" className="select" defaultValue={account?.ownerId ?? ""}>
              <option value="">{account ? "Unassigned" : user?.name ?? "Current user"}</option>
              {missingOwner && account?.ownerId ? <option value={account.ownerId}>{account.ownerName ?? "Current owner"}</option> : null}
              {ownerOptions.map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </Field>
          <Field label="Company name *"><input name="name" className="input" maxLength={160} required autoFocus defaultValue={account?.name} /></Field>
          <Field label="Phone"><input name="phone" type="tel" className="input" maxLength={40} defaultValue={account?.phone} /></Field>
          <Field label="Account site"><input name="site" className="input" maxLength={160} defaultValue={account?.site} /></Field>
          <Field label="Website"><input name="website" type="url" className="input" placeholder="https://example.com" defaultValue={account?.website} /></Field>
          <Field label="Account number"><input name="number" className="input" maxLength={80} defaultValue={account?.number} /></Field>
          <Field label="Account type">
            <select name="type" className="select" defaultValue={account?.type ?? ""}>
              <option value="">None</option>
              {customerTypes.map((type) => <option key={type} value={type}>{customerTypeLabels[type]}</option>)}
            </select>
          </Field>
          <Field label="Ownership"><OptionList name="ownership" options={ownershipTypes} defaultValue={account?.ownership} /></Field>
          <Field label="Industry"><OptionList name="industry" options={industries} defaultValue={account?.industry} /></Field>
          <Field label="Email"><input name="email" type="email" className="input" defaultValue={account?.email} /></Field>
        </div>
      </section>
      <section aria-labelledby="account-addresses" className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="account-addresses" className="text-lg font-bold text-ink">Address information</h2>
          <button type="button" className="btn-secondary" onClick={() => {
            if (!form.current) return;
            copyAddressFields(form.current, "billing", "shipping");
            toast({ title: "Billing address copied" });
          }}><Copy aria-hidden="true" className="size-4" /> Copy to shipping</button>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <AddressFields variant="billing" label="Billing address" clearable showCoordinates={false} defaultValues={account?.billingAddress} />
          <AddressFields variant="shipping" label="Shipping address" clearable showCoordinates={false} defaultValues={account?.shippingAddress} />
        </div>
      </section>
      {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">{error}</p> : null}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving || !user}>
          {saving ? (editing ? "Updating…" : "Creating…") : editing ? "Save changes" : "Create Company"}
        </button>
      </div>
    </form>
  );
}
