"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { customerTypes, customerTypeLabels, type BusinessAccount, type BusinessAccountInput, type CustomerType } from "@herbal/types";
import { copyAddressFields, readAddress } from "@/components/ui/address-fields";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export const ownershipTypes = ["Private", "Public", "Partnership", "Sole proprietorship", "Nonprofit", "Government", "Other"];
export const industries = ["Healthcare", "Pharmaceuticals", "Wellness", "Retail", "Wholesale", "Manufacturing", "Distribution", "Other"];

export function readCompany(read: (key: string) => string): BusinessAccountInput {
  const optional = (key: string) => read(key) || undefined;
  const name = read("name");
  if (!name) throw new Error("Enter the company name.");
  const domain = read("website");
  let website: string | undefined;
  if (domain) {
    try {
      const url = new URL(domain.includes("://") ? domain : "https://" + domain);
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error();
      website = url.href;
    } catch {
      throw new Error("Enter a valid company domain, such as example.com.");
    }
  }
  function address(prefix: string) {
    const values = readAddress(read, prefix);
    return Object.values(values).some(Boolean) ? values : undefined;
  }
  return {
    name, website, ownerId: optional("ownerId"), phone: optional("phone"), email: optional("email"),
    number: optional("number"), site: optional("site"), industry: optional("industry"),
    type: optional("type") as CustomerType | undefined, ownership: optional("ownership"),
    billingAddress: address("billing"), shippingAddress: address("shipping"),
  };
}

const options = ["Company owner", "Industry", "Type", "Billing address", "Email", "Phone number", "Account site", "Account number", "Ownership", "Shipping address"];
const addressFields = [
  ["city","City",100], ["state","State/Region",100], ["country","Country/Region",100],
  ["building","Flat, house, or building",160], ["line1","Street address",240], ["postalCode","Postal code",24],
] as const;
const control = "mt-2 block h-[52px] w-full rounded-lg border border-neutral-500 bg-white px-4 font-normal outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600";

export function companyChanges(account: BusinessAccount, original: FormData, data: FormData): Partial<BusinessAccountInput> {
  const changed = (key: string) => data.has(key) && data.get(key) !== original.get(key);
  const values = readCompany(key => key === "website" && !changed(key) ? "" : String(data.get(key) ?? "").trim());
  const patch: Partial<BusinessAccountInput> = {};
  for (const key of ["name","website","phone","email","industry","ownership","site","number","ownerId"] as const) {
    if (changed(key)) patch[key] = values[key] ?? "";
  }
  if (changed("type")) patch.type = (values.type ?? "") as CustomerType;
  for (const prefix of ["billing","shipping"] as const) {
    const key = prefix === "billing" ? "billingAddress" : "shippingAddress";
    const address = { ...account[key] };
    for (const [field] of addressFields) {
      const name = prefix + "-" + field;
      if (!changed(name)) continue;
      const value = String(data.get(name) ?? "").trim();
      if (value) address[field] = value;
      else delete address[field];
      patch[key] = address;
    }
  }
  return patch;
}

export function CompanyFields({ started, account }: { started: boolean; account?: BusinessAccount }) {
  const { user, state } = useCrm();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);

  function input(name: string, label: string, maxLength: number, type = "text", value?: string) {
    const initial = value ?? account?.[name as "name" | "website" | "email" | "phone" | "site" | "number"];
    return <label key={name} className="block font-semibold">{label}
      <input className={control} name={name} maxLength={maxLength} type={type} defaultValue={initial} required={name === "name"}
        autoComplete={name === "name" ? "organization" : undefined} />
    </label>;
  }
  function select(name: "industry" | "ownership", label: string, choices: string[]) {
    const current = account?.[name];
    return <label className="block font-semibold">{label}
      <select className={control} name={name} defaultValue={current ?? ""}><option value="">None</option>
        {current && !choices.includes(current) && <option>{current}</option>}
        {choices.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>;
  }
  function address(prefix: string) {
    return addressFields.map(([key,label,max]) => input(prefix + "-" + key,label,max,"text",account?.[prefix === "billing" ? "billingAddress" : "shippingAddress"]?.[key]));
  }
  const fields = [
    <label key="owner" className="block font-semibold">Company owner
      <select className={control} name="ownerId" defaultValue={account?.ownerId ?? ""}>
        <option value="">{account ? "Unassigned" : user?.name ?? "Current user"}</option>
        {account && user && <option value={user.id}>{user.name}</option>}
        {account?.ownerId && account.ownerId !== user?.id && !state.insights.team.some(row => row.id === account.ownerId) &&
          <option value={account.ownerId}>{account.ownerName ?? "Current owner"}</option>}
        {user?.role === "admin" && state.insights.team.filter(row => row.id !== user.id).map(row =>
          <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label>,
    select("industry","Industry",industries),
    <label key="type" className="block font-semibold">Type
      <select className={control} name="type" defaultValue={account?.type ?? ""}><option value="">None</option>
        {customerTypes.map(type => <option key={type} value={type}>{customerTypeLabels[type]}</option>)}
      </select>
    </label>,
    address("billing"), input("email","Email",254,"email"), input("phone","Phone number",40,"tel"),
    input("site","Account site",160), input("number","Account number",80), select("ownership","Ownership",ownershipTypes),
    <div key="shipping" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5">
        <h3 className="text-lg font-semibold">Shipping address</h3>
        {!hidden.includes("Billing address") && <button type="button" className="font-semibold text-blue-700"
          onClick={event => { copyAddressFields(event.currentTarget.form!, "billing", "shipping"); toast({ title: "Billing address copied" }); }}>
          Copy billing address
        </button>}
      </div>
      {address("shipping")}
    </div>,
  ];
  return <div className="space-y-4">
    <div className="text-right">
      <button type="button" aria-expanded={editing} className="inline-flex items-center gap-2 font-semibold text-blue-700"
        onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit this form"} <ExternalLink size={16} /></button>
    </div>
    {editing && <fieldset className="grid gap-2 rounded-xl border border-line p-4 sm:grid-cols-2">
      <legend className="font-semibold">Optional fields for this session</legend>
      {options.map(label => <label key={label} className="flex items-center gap-2">
        <input type="checkbox" checked={!hidden.includes(label)} onChange={event =>
          setHidden(event.target.checked ? hidden.filter(value => value !== label) : [...hidden,label])} />{label}
      </label>)}
    </fieldset>}
    {input("website","Company domain name",2048)}
    {input("name","Company name",160)}
    <div className="relative min-h-40 pt-1">
      <fieldset disabled={!started} className="space-y-4 disabled:opacity-20">
        {options.map((label,index) => <fieldset key={label} hidden={hidden.includes(label)} disabled={hidden.includes(label)}
          aria-label={label} className="min-w-0 space-y-4">{fields[index]}</fieldset>)}
      </fieldset>
      {!started && <p className="pointer-events-none absolute inset-x-0 top-16 mx-auto max-w-sm text-center text-lg font-medium text-neutral-600">
        Start by entering a domain name, a company name, or both.</p>}
    </div>
  </div>;
}
