"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Copy } from "lucide-react";
import { customerTypeLabels, customerTypes, type BusinessAccount, type BusinessAccountInput, type CustomerType } from "@herbal/types";
import { AddressFields, copyAddressFields, Field, readAddress } from "@/components/ui/address-fields";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { createBusinessAccount, listBusinessAccounts } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const ratings = ["Hot", "Warm", "Cold"];
const ownershipTypes = ["Private", "Public", "Partnership", "Sole proprietorship", "Nonprofit", "Government", "Other"];
const industries = ["Healthcare", "Pharmaceuticals", "Wellness", "Retail", "Wholesale", "Manufacturing", "Distribution", "Other"];

function OptionList({ name, options }: { name: string; options: string[] }) {
  return (
    <select name={name} className="select">
      <option value="">None</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  );
}

export function CreateAccountForm() {
  const { user, state } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const [parents, setParents] = useState<BusinessAccount[]>([]);
  const [parentError, setParentError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listBusinessAccounts().then(({ data }) => {
      if (current) setParents(data);
    }).catch(() => {
      if (current) setParentError(true);
    });
    return () => { current = false; };
  }, [user?.id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const optional = (key: string) => read(key) || undefined;
    const billing = readAddress(read, "billing");
    const shipping = readAddress(read, "shipping");
    const hasValues = (address: ReturnType<typeof readAddress>) => Object.values(address).some((value) => value !== undefined && value !== "");
    const annualRevenue = optional("annualRevenue");
    const employees = optional("employees");
    const name = read("name");
    if (!name) {
      setError("Enter the account name.");
      return;
    }
    const website = optional("website");
    if (website && !/^https?:\/\//i.test(website)) {
      setError("Enter a website starting with https:// or http://.");
      return;
    }
    const input: BusinessAccountInput = {
      name,
      ownerId: optional("ownerId"),
      rating: optional("rating"),
      phone: optional("phone"),
      site: optional("site"),
      fax: optional("fax"),
      parentId: optional("parentId"),
      website,
      email: optional("email"),
      number: optional("number"),
      ticker: optional("ticker"),
      type: optional("type") as CustomerType | undefined,
      ownership: optional("ownership"),
      industry: optional("industry"),
      annualRevenue: annualRevenue === undefined ? undefined : Number(annualRevenue),
      employees: employees === undefined ? undefined : Number(employees),
      sicCode: optional("sicCode"),
      billingAddress: hasValues(billing) ? billing : undefined,
      shippingAddress: hasValues(shipping) ? shipping : undefined,
    };
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const account = await createBusinessAccount(input);
      toast({ title: "Account created successfully", description: account.name, tone: "success" });
      router.replace("/accounts");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the account.");
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form ref={form} onSubmit={(event) => void save(event)} className="space-y-5">
      <div className="flex items-start gap-3">
        <Link href="/accounts" aria-label="Back to Accounts" title="Back to Accounts" className="icon-btn mt-0.5 shrink-0">
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <PageHeader eyebrow="Sales / Accounts" title="Create Account" />
      </div>
      <section aria-labelledby="account-information" className="card p-5 sm:p-6">
        <h2 id="account-information" className="mb-5 flex items-center gap-2 text-lg font-bold text-ink"><Building2 aria-hidden="true" className="size-5 text-emerald" /> Account information</h2>
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          <Field label="Account owner">
            <select name="ownerId" className="select">
              <option value="">{user?.name ?? "Current user"}</option>
              {user?.role === "admin" ? state.insights.team.filter(({ id }) => id !== user.id).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              )) : null}
            </select>
          </Field>
          <Field label="Rating"><OptionList name="rating" options={ratings} /></Field>
          <Field label="Account name *"><input name="name" className="input" maxLength={160} required autoFocus /></Field>
          <Field label="Phone"><input name="phone" type="tel" className="input" maxLength={40} /></Field>
          <Field label="Account site"><input name="site" className="input" maxLength={160} /></Field>
          <Field label="Fax"><input name="fax" type="tel" className="input" maxLength={40} /></Field>
          <Field label="Parent account">
            <select name="parentId" className="select">
              <option value="">{parentError ? "Account list is unavailable" : "None"}</option>
              {parents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </Field>
          <Field label="Website"><input name="website" type="url" className="input" placeholder="https://example.com" /></Field>
          <Field label="Account number"><input name="number" className="input" maxLength={80} /></Field>
          <Field label="Ticker symbol"><input name="ticker" className="input" maxLength={30} /></Field>
          <Field label="Account type">
            <select name="type" className="select">
              <option value="">None</option>
              {customerTypes.map((type) => <option key={type} value={type}>{customerTypeLabels[type]}</option>)}
            </select>
          </Field>
          <Field label="Ownership"><OptionList name="ownership" options={ownershipTypes} /></Field>
          <Field label="Industry"><OptionList name="industry" options={industries} /></Field>
          <Field label="Employees"><input name="employees" type="number" className="input" min={0} max={2147483647} step={1} /></Field>
          <Field label="Annual revenue (INR)"><input name="annualRevenue" type="number" className="input" min={0} max={999999999999999} step="0.01" /></Field>
          <Field label="SIC code"><input name="sicCode" className="input" maxLength={24} /></Field>
          <Field label="Email"><input name="email" type="email" className="input" /></Field>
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
          <AddressFields variant="billing" label="Billing address" clearable />
          <AddressFields variant="shipping" label="Shipping address" clearable />
        </div>
      </section>
      {error ? <p role="alert" className="rounded-xl border border-clay/25 bg-clay/10 px-4 py-3 text-sm text-clay">{error}</p> : null}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving || !user}>
          {saving ? "Creating…" : "Create Account"}
        </button>
      </div>
    </form>
  );
}
