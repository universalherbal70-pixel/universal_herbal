"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { currency } from "@herbal/shared";
import { customerTypeLabels, type BusinessAccount, type BusinessAddress } from "@herbal/types";
import { CompanyTickets } from "./company-tickets";
import { CompanyRecords } from "./company-records";
import { CompanyContacts } from "./company-contacts";
import { AccountActions } from "@/components/accounts/account-actions";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { AllActivities } from "@/components/activity/all-activities";
import { RecordSamples } from "@/components/products/record-samples";
import { Building2, CalendarDays, ChevronLeft, ClipboardCheck, ExternalLink, Folder, Mail, Phone, StickyNote } from "lucide-react";
import type { SalesActivityKind } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { getBusinessAccount, listBusinessAccounts } from "@/lib/api";
import { combinedDeals } from "@/lib/deals";
import { useCrm } from "@/lib/crm-store";

const quickActions = [
  ["note", "Note", StickyNote],
  ["email", "Email", Mail],
  ["call-connected", "Call", Phone],
  ["task", "Task", ClipboardCheck],
  ["meeting", "Meet", CalendarDays],
] as const;

function AddressDetails({ title, address }: { title: string; address?: BusinessAddress }) {
  const entries = [address?.building, address?.line1, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean);
  if (!entries.length && address?.latitude == null && address?.longitude == null) return null;
  const coordinates = [address?.latitude, address?.longitude].filter((value) => value !== undefined);
  return (
    <section className="card min-w-0 p-5">
      <h2 className="section-title">{title}</h2>
      <p className="mt-3 break-words text-sm text-ink-soft">{entries.join(", ")}</p>
      {coordinates.length ? <p className="mt-1 text-sm text-muted">{coordinates.join(", ")}</p> : null}
    </section>
  );
}

export function AccountDetails({ id }: { id: string }) {
  const router = useRouter();
  const requested = useSearchParams().get("associated");
  const associated = requested === "contacts" || requested === "deals" || requested === "samples" ? requested : null;
  const { user, state, hydrated, error: workspaceError } = useCrm();
  const [documents, setDocuments] = useState(false);
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const [directory, setDirectory] = useState<BusinessAccount[] | null>();
  const [account, setAccount] = useState<BusinessAccount>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    listBusinessAccounts().then(({ data }) => {
      if (current) setDirectory(data);
    }).catch(() => { if (current) setDirectory(null); });
    getBusinessAccount(id).then((data) => {
      if (current) setAccount(data);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : "Could not load the company.");
    });
    return () => { current = false; };
  }, [id]);

  const back = <Link href="/accounts" className="btn-secondary">Back to Companies</Link>;
  if (error) return <div className="space-y-4"><PageHeader eyebrow="Sales / Companies" title="Company" actions={back} /><p role="alert" className="text-sm text-clay">{error}</p></div>;
  if (!account || account.id !== id) return <p role="status" className="text-sm text-muted">Loading company…</p>;


  const fields = [
    ["Company owner", account.ownerName],
    ["Rating", account.rating],
    ["Company site", account.site],
    ["Phone", account.phone && <a href={`tel:${account.phone}`} className="text-forest hover:underline">{account.phone}</a>],
    ["Parent company", account.parentId ? <Link className="text-forest hover:underline" href={`/accounts/${account.parentId}`}>{account.parentName ?? "View company"}</Link> : undefined],
    ["Fax", account.fax],
    ["Company number", account.number],
    ["Company type", account.type ? customerTypeLabels[account.type] : undefined],
    ["Ticker symbol", account.ticker],
    ["Industry", account.industry],
    ["Ownership", account.ownership],
    ["Annual revenue", account.annualRevenue === undefined ? undefined : currency(account.annualRevenue)],
    ["Employees", account.employees?.toLocaleString("en-IN")],
    ["SIC code", account.sicCode],
    ["Email", account.email && <a href={`mailto:${account.email}`} className="text-forest hover:underline">{account.email}</a>],
  ] as const;

  // Contacts and deals store a company name, not a business account ID.
  const name = account.name.trim().toLowerCase();
  const ambiguous = directory?.some((other) => other.id !== id && other.name.trim().toLowerCase() === name);
  const uniqueName = directory && !ambiguous && name ? name : undefined;
  const matches = (row: { company?: string }) => !!uniqueName && row.company?.trim().toLowerCase() === uniqueName;
  const contacts = state.customers.filter(matches);
  const contactIds = new Set(contacts.map((contact) => contact.id));
  const orders = state.orders.filter((order) => contactIds.has(order.customerId));
  const deals = combinedDeals(state.deals.filter(matches), state.leads.filter(matches));
  const relatedRecords = directory === null || workspaceError ? (
      <p role="alert" className="card p-5 text-sm text-clay">Some linked records could not be loaded.</p>
    ) : !hydrated || !directory ? (
      <p role="status" className="card p-5 text-sm text-muted">Loading associated records...</p>
    ) : ambiguous ? (
      <p className="card p-5 text-sm text-muted">Multiple companies share this name. Only activities linked directly to this company are shown.</p>
    ) : (
      <>
        {(!associated || associated === "contacts") && <CompanyContacts companyId={id} contacts={contacts} />}
        {(!associated || associated === "deals") && <CompanyRecords companyId={id} kind="deals" rows={deals}
          fields={(row) => [row.name, row.stage, row.details?.deal?.contactName]}>
          {(row) => (
            <>
              <Link href={row.href} className="font-semibold text-forest hover:underline">{row.name}</Link>
              <p className="text-muted"><span className="capitalize">{row.stage}</span> &middot; {currency(row.value)}</p>
            </>
          )}
        </CompanyRecords>}
        {!associated && <CompanyTickets key={id} companyId={id} companyName={account.name} />}
        {(!associated || associated === "samples") && <RecordSamples companyId={id} contactIds={contacts.map(({ id }) => id)} />}
        {!associated && <CompanyRecords companyId={id} kind="orders" rows={orders}
          fields={(order) => [order.number, order.customerName, order.status]}>
          {(order) => (
            <>
              <Link href={`/orders/${encodeURIComponent(order.id)}`} className="font-semibold text-forest hover:underline">{order.number}</Link>
              <p>{order.customerName}</p>
              <p className="text-muted"><span className="capitalize">{order.status}</span> &middot; {currency(order.total)}</p>
            </>
          )}
        </CompanyRecords>}
      </>
    );

  if (associated) return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales / Companies" title={account.name} actions={
        <div className="flex flex-wrap gap-2">
          <Link href={`/accounts/${encodeURIComponent(id)}`} className="btn-secondary">Company details</Link>
          <Link href="/accounts" className="btn-secondary">All Companies</Link>
        </div>
      } />
      {relatedRecords}
    </div>
  );

  const records = new Set([
    `company:${id}`,
    ...contacts.map((contact) => `contact:${contact.id}`),
    ...deals.map((deal) => deal.id),
  ]);
  const emails = new Set<string>();
  for (const person of [account, ...contacts]) {
    const email = person.email?.trim().toLowerCase();
    if (email) emails.add(email);
  }
  // An unlinked email is ambiguous if another company uses the address.
  for (const other of directory ?? []) {
    if (other.id !== id && other.email) emails.delete(other.email.trim().toLowerCase());
  }
  for (const other of state.customers) {
    if (!matches(other) && other.email) emails.delete(other.email.trim().toLowerCase());
  }
  if (!directory || !hydrated || workspaceError) emails.clear();
  const company = { account, records, emails, uniqueName, quickKind, closeQuickAction: () => setQuickKind(undefined) };
  const info = fields.filter(([, value]) => value != null && value !== "");

  if (documents) return (
    <div className="space-y-4">
      <PageHeader eyebrow="Company documents" title={account.name} actions={
        <button className="btn-secondary" onClick={() => setDocuments(false)}>Back to overview</button>
      } />
      <DocumentsWorkspace scope={{ kind: "company", id, name: account.name }} />
    </div>
  );

  return (
    <div className="company-overview grid items-start gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]">
      <div role="region" aria-label="Company information" tabIndex={0} className="scroll-thin min-w-0 space-y-4">
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line px-3 py-2">
            <Link className="inline-flex items-center gap-1 text-sm font-semibold text-forest" href="/accounts">
              <ChevronLeft className="size-4" /> Companies
            </Link>
            {user?.role === "admin" && <AccountActions compact account={account} onDeleted={() => router.push("/accounts")} />}
          </div>
          <div className="p-4">
            <h1 className="flex items-start gap-2 text-lg font-bold leading-tight text-ink [overflow-wrap:anywhere]">
              <Building2 className="mt-0.5 size-5 shrink-0 text-forest" />{account.name}
            </h1>
            {account.website && <div className="mt-1 text-sm font-medium text-forest [overflow-wrap:anywhere]">
              {/^https?:\/\//i.test(account.website) ? (
                <a href={account.website} target="_blank" rel="noreferrer" className="hover:underline">
                  {account.website.replace(/^https?:\/\//i, "")} <ExternalLink className="inline size-3" />
                </a>
              ) : account.website}
            </div>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))] gap-y-2 px-2 pb-4">
            {quickActions.map(([kind, label, Icon]) => (
              <button key={kind} type="button" onClick={() => setQuickKind(kind)} title={"Log " + label}
                className="flex cursor-pointer flex-col items-center gap-1 text-xs text-ink hover:text-forest">
                <Icon className="size-8 rounded-full border border-line p-2 hover:bg-mint" />{label}
              </button>
            ))}
            <button type="button" onClick={() => setDocuments(true)} title="Documents" aria-label="Documents"
              className="flex cursor-pointer flex-col items-center gap-1 text-xs text-ink hover:text-forest">
              <Folder className="size-8 rounded-full border border-line p-2 hover:bg-mint" />Docs
            </button>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="section-title">Company information</h2>
          {!info.length && <p className="mt-3 text-sm text-muted">No company details recorded yet.</p>}
          <dl className="mt-2 divide-y divide-line">
            {info.map(([label, value]) => (
              <div key={label} className="py-2.5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <AddressDetails title="Billing address" address={account.billingAddress} />
        <AddressDetails title="Shipping address" address={account.shippingAddress} />
      </div>
      <div role="region" aria-label="Activity timeline" tabIndex={0} className="scroll-thin min-w-0">
        <AllActivities company={company} />
      </div>
      <aside aria-label="Related records" tabIndex={0} className="scroll-thin min-w-0 space-y-4 md:col-span-2 lg:col-span-1">
        {relatedRecords}
      </aside>
    </div>
  );
}
