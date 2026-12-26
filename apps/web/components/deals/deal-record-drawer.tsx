"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Info, Search, X } from "lucide-react";
import { customerTypeLabels, type BusinessAccount, type Customer, type Lead } from "@herbal/types";
import { ContactFields, contactChanges, readContact } from "@/components/customers/contact-fields";
import { associateDeal, createBusinessAccount, listBusinessAccounts, updateBusinessAccount } from "@/lib/api";
import { CompanyFields, companyChanges, readCompany } from "@/components/accounts/company-fields";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

const button = "rounded-full border border-neutral-300 px-6 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-40";
const submit = button + " border-transparent bg-forest text-white disabled:bg-neutral-300 disabled:text-neutral-700";

type DrawerProps = ({
  kind: "contact" | "company";
  record: Lead;
  directory?: BusinessAccount[] | null;
  company?: BusinessAccount;
  linked: Set<string>;
  onCompany: (row: BusinessAccount) => void;
  onChange: (row: Lead) => void;
  close: () => void;
  companyContacts?: never;
  customerId?: never;
} | {
  kind: "contact";
  company?: BusinessAccount;
  companyContacts?: Customer[];
  customerId?: never;
  close: () => void;
  record?: never;
  directory?: never;
  linked?: never;
  onCompany?: never;
  onChange?: never;
} | {
  kind: "company";
  customerId?: string;
  directory?: BusinessAccount[] | null;
  linked?: Set<string>;
  onCompany: (row: BusinessAccount) => void;
  close: () => void;
  record?: never;
  company?: never;
  companyContacts?: never;
  onChange?: never;
}) & { dealId?: string; editing?: Customer; editAccount?: BusinessAccount };

export function DealRecordDrawer({ kind, record, directory, company, linked = new Set<string>(), onCompany, onChange, close, companyContacts, customerId, dealId, editing, editAccount }: DrawerProps) {
  const { state, user, addCustomer, updateCustomer, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const isEditing = Boolean(editing || editAccount);
  const standalone = !companyContacts && !record && !customerId;
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [create, setCreate] = useState(true);
  const [started, setStarted] = useState(isEditing);
  const original = useRef<FormData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("");
  const [since, setSince] = useState("");
  const [order, setOrder] = useState("recent");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(0);
  const contact = kind === "contact";
  const [accounts, setAccounts] = useState<BusinessAccount[] | null>();
  const loadCompanies = contact && !company && !directory;
  useEffect(() => {
    if (!loadCompanies) return;
    let active = true;
    listBusinessAccounts().then(({ data }) => { if (active) setAccounts(data); })
      .catch(() => { if (active) setAccounts(null); });
    return () => { active = false; };
  }, [loadCompanies]);
  const companies = directory ?? accounts ?? [];
  const label = contact ? "Contact" : "Company";
  const plural = contact ? "Contacts" : "Companies";
  const normalize = (value?: string) => value?.trim().toLowerCase() ?? "";
  const name = normalize(record?.details?.deal?.contactName);
  const named = contact && name ? state.customers.filter(row => normalize(row.name) === name) : [];
  const associated = named.filter(row => linked.has(row.id));
  const companyName = normalize(record?.company);
  const candidates = associated.length ? associated : named.filter(row =>
    company && row.contactDetails?.linkedCompanyIds?.length
      ? row.contactDetails.linkedCompanyIds.includes(company.id)
      : !companyName || normalize(row.company) === companyName);
  const byEmail = candidates.filter(row => record?.email && normalize(row.email) === normalize(record.email));
  const existingContacts = companyContacts ?? (candidates.length === 1 ? candidates : byEmail.length === 1 ? byEmail : []);
  const [pendingRecord, setPendingRecord] = useState("");
  const targets = companyContacts ? [] : contact
    ? existingContacts.filter(row => !record?.details?.linkedContactIds?.includes(row.id)).map(row => row.id)
    : [];
  const records = contact ? existingContacts : (directory ?? []).filter(row => linked.has(row.id));
  const term = query.trim().toLowerCase();
  const rows = records.filter(row => (!owner || row.ownerId === owner) &&
    (!since || (row.createdAt && Date.parse(row.createdAt) >= Date.parse(since + "T00:00:00"))) &&
    ([row.name, row.email, row.phone, row.website]
      .some(value => value && value.toLowerCase().includes(term)) ||
      (/^[+\d ()-]+$/.test(term) && /\d/.test(term) && row.phone?.replace(/\D/g, "").includes(term.replace(/\D/g, "")))))
    .sort((a,b) => order === "name" ? a.name.localeCompare(b.name) : (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const start = page * limit;

  useEffect(() => {
    const panel = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (form.current) original.current = new FormData(form.current);
    panel.showModal();
    return () => { panel.close(); document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    if (create) form.current?.querySelector<HTMLInputElement>("input[name]")?.focus();
    else search.current?.focus();
  }, [create, contact]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !user) return;
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const again = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    let created = create ? pendingRecord : "";
    setBusy(true);
    setError("");
    try {
      if (editAccount && kind === "company") {
        if (!original.current) throw new Error("Company details are still loading.");
        const changes = companyChanges(editAccount, original.current, data);
        if (Object.keys(changes).length) onCompany(await updateBusinessAccount(editAccount.id, changes));
        toast({ title: "Company updated", tone: "success" });
        close();
        return;
      }
      if (editing) {
        if (!original.current) throw new Error("Contact details are still loading.");
        const changes = contactChanges(original.current, data);
        if (Object.keys(changes).length) await updateCustomer(editing.id, changes);
        toast({ title: "Contact updated", tone: "success" });
        close();
        return;
      }
      if (create && !created) {
        if (contact) {
          if (!company && read("company") && !directory && !accounts) {
            throw new Error(accounts === null ? "Company directory unavailable. Reopen this form to retry." : "Company directory is loading. Try again shortly.");
          }
          const saved = await addCustomer(readContact(read, company, companies));
          created = saved.id;
        } else {
          const saved = await createBusinessAccount(readCompany(read));
          created = saved.id;
          onCompany(saved);
        }
      }
      for (const id of created ? [created] : targets) {
        if (record) onChange(await associateDeal(record.id, "deal", kind, id));
        else if (dealId) await associateDeal(dealId, "deal", kind, id);
        else if (customerId) await updateCustomer(customerId, { linkCompanyId: id });
      }
      if (created) toast({ title: label + " created successfully", tone: "success" });
      setPendingRecord("");
      if (again) {
        form.current?.reset();
        setStarted(false);
        requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("input[name]")?.focus());
      } else close();
    } catch (cause) {
      if (created) {
        setPendingRecord(created);
        setError(label + " created. Linking failed. Retry linking without creating a duplicate.");
      } else setError(cause instanceof Error ? cause.message : "Could not save changes.");
    } finally {
      setBusy(false);
      if (!editing) void reloadWorkspace();
    }
  }


  return <dialog ref={dialog} aria-labelledby="record-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[750px] bg-white p-0 text-neutral-800 shadow-2xl backdrop:bg-black/20">
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-neutral-300 px-6 py-6 sm:px-12">
        <h2 id="record-title" className="text-2xl font-semibold">{isEditing ? "Edit" : create ? "Create" : "Add existing"} {label}</h2>
        <button type="button" disabled={busy} aria-label="Close" onClick={close}><X strokeWidth={1.4} /></button>
      </header>
      {!standalone && <div className="mx-6 grid grid-cols-2 border-b border-neutral-300 sm:mx-12">
        {[true,false].map(tab => <button key={String(tab)} type="button" disabled={busy} aria-pressed={create === tab}
          onClick={() => { setCreate(tab); setError(""); }}
          className={"-mb-px border-b-4 py-5 " + (create === tab ? "border-orange-600 font-semibold" : "border-transparent text-neutral-600")}>
          {tab ? "Create new" : "Add existing"}
        </button>)}
      </div>}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-12">
        <form id="drawer-create" ref={form} hidden={!create} onSubmit={save} onInput={event => {
          const data = new FormData(event.currentTarget);
          if (!isEditing) setStarted((contact ? ["email","firstName","lastName","name"] : ["website","name"]).some(key => String(data.get(key) ?? "").trim()));
        }}>
          <fieldset disabled={busy || !!pendingRecord} className="space-y-5">
            {contact ? <ContactFields editing={editing} company={company} initialCompany={record?.company} directory={companies} started={started} />
              : <CompanyFields account={editAccount} started={started} />}
          </fieldset>
        </form>
        <form id="drawer-link" hidden={create} onSubmit={save}>
          <fieldset disabled={busy} className="space-y-5">
            <div className="relative">
              <input type="search" ref={search} aria-label={"Search " + plural} placeholder={"Search " + plural}
                className="h-12 w-full rounded-full border border-neutral-400 px-5 pr-12 focus:outline-2 focus:outline-blue-600"
                value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} />
              <Search className="pointer-events-none absolute top-3.5 right-5 size-5 text-neutral-500" />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
              <select aria-label={label + " owner"} className="max-w-48" value={owner} onChange={event => { setOwner(event.target.value); setPage(0); }}>
                <option value="">{label} owner</option>
                {Array.from(new Map(records.flatMap(row => row.ownerId ? [[row.ownerId, row.ownerName || row.ownerId] as const] : [])),
                  ([id,name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <label>Create date <input type="date" className="font-normal" value={since} onChange={event => { setSince(event.target.value); setPage(0); }} /></label>
              {(since || owner || query) && <button type="button" onClick={() => { setOwner(""); setSince(""); setQuery(""); setPage(0); }}>Clear filters</button>}
            </div>
            <div className="flex flex-wrap justify-between gap-2 font-semibold">
              <span>{rows.length} {rows.length === 1 ? label : plural}</span>
              <select aria-label="Sort records" value={order} onChange={event => { setOrder(event.target.value); setPage(0); }}>
                <option value="recent">Default (Recently added)</option><option value="name">Name A–Z</option>
              </select>
            </div>
            {!contact && !directory ? <p>{directory === null ? "Could not load companies." : "Loading companies..."}</p> :
              !rows.length && <p>{companyContacts?.length === 0 ? "No contacts are linked to this company." : contact && !existingContacts.length ? "No unique contact matches the contact name on this deal." : "No matching records."}</p>}
            {rows.slice(start,start+limit).map(row => contact && "status" in row ?
              <div key={row.id} className="relative rounded-lg py-2">
                <label className="flex items-start gap-3 pr-10 text-lg text-neutral-600">
                  <input type="checkbox" checked disabled className="mt-1 size-6 shrink-0" />
                  <span className="min-w-0 break-words">{row.name} {row.email && "(" + row.email + ")"}</span>
                </label>
                <details>
                  <summary aria-label="Contact details" className="absolute top-2 right-1 cursor-pointer list-none"><Info className="size-5" /></summary>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {Object.entries({
                  Email: row.email, "Phone number": row.phone, Company: row.company,
                  "Contact owner": row.ownerName, "Job title": row.contactDetails?.title,
                  Department: row.contactDetails?.department, Mobile: row.contactDetails?.mobile,
                  "Other phone": row.contactDetails?.otherPhone, Website: row.website,
                  "Customer type": customerTypeLabels[row.type], Status: row.status,
                  Address: [row.address?.line1, row.city, row.state, row.address?.postalCode, row.address?.country].filter(Boolean).join(", "),
                  Tags: row.tags?.join(", "), Notes: row.notes,
                }).map(([name,value]) => value && <div key={name} className="min-w-0">
                  <dt className="text-sm font-semibold text-neutral-600">{name}</dt>
                  <dd className="mt-1 break-words whitespace-pre-wrap">{value}</dd>
                </div>)}
              </dl>
                </details>
              </div> : <label key={row.id} className="flex items-start gap-3 break-words">
              <input type="checkbox" className="mt-1 size-5 shrink-0" checked disabled />
              <span className="min-w-0">{row.name} {row.email && "(" + row.email + ")"}
                <small className="block text-neutral-500">{[row.phone,linked.has(row.id) && "Already linked"].filter(Boolean).join(" · ")}</small>
              </span>
            </label>)}
            <div className="flex gap-4 text-sm font-semibold">
              <select aria-label="Items per page" value={limit} onChange={event => { setLimit(Number(event.target.value)); setPage(0); }}>
                {[10,25,50].map(n => <option key={n} value={n}>{n} items</option>)}
              </select>
              {page > 0 && <button type="button" onClick={() => setPage(page-1)}>Previous</button>}
              {start+limit < rows.length && <button type="button" onClick={() => setPage(page+1)}>Next</button>}
            </div>
          </fieldset>
        </form>
      </div>
      <footer className="mx-6 border-t border-neutral-200 py-5 sm:mx-12">
        {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {isEditing ? <button className={submit} form="drawer-create" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button> : create && pendingRecord ? <button className={submit} form="drawer-create" disabled={busy}>Retry linking</button> : create ? <>
            <button className={submit} form="drawer-create" disabled={busy || !started}>Create</button>
            <button className={submit} form="drawer-create" value="another" disabled={busy || !started}>Create and add another</button>
          </> : targets.length > 0 && <button className={submit} form="drawer-link" disabled={busy || !targets.length || (contact && !rows.length)}>Save{targets.length ? " (" + targets.length + ")" : ""}</button>}
          <button className={button} type="button" disabled={busy} onClick={close}>{!targets.length && !create ? "Done" : "Cancel"}</button>
        </div>
      </footer>
    </div>
  </dialog>;
}
