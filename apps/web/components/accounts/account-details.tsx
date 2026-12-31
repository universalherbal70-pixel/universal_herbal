"use client";
import { RelatedHeading } from "@/components/ui/related-heading";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DealActions } from "@/components/deals/deal-actions";
import { useRouter } from "next/navigation";
import { currency } from "@herbal/shared";
import { customerTypeLabels, type BusinessAccount, type BusinessAddress } from "@herbal/types";
import { AddRelatedOrder } from "@/components/orders/new-order-modal";
import { RelatedPayments } from "@/components/accounts/related-payments";
import { QuickActions, RecordOverview } from "./record-overview";
import { CompanyTickets } from "./company-tickets";
import { DealLineItems } from "@/components/deals/deal-products";
import { AddRelatedDeal } from "@/components/deals/new-deal-form";
import { CompanyRecords } from "./company-records";
import { CompanyContacts } from "./company-contacts";
import { AccountActions } from "@/components/accounts/account-actions";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { AllActivities } from "@/components/activity/all-activities";
import { RecordSamples } from "@/components/products/record-samples";
import { Building2, ChevronLeft, ExternalLink } from "lucide-react";
import type { SalesActivityKind } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { getBusinessAccount, listBusinessAccounts } from "@/lib/api";
import { pipelineDeal, dealStageLabel } from "@/lib/deals";
import { useCrm } from "@/lib/crm-store";

function AddressDetails({ title, address }: { title: string; address?: BusinessAddress }) {
  const entries = [address?.building, address?.line1, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean);
  if (!entries.length) return null;
  return (
    <section className="card min-w-0 p-5">
      <h2 className="section-title">{title}</h2>
      <p className="mt-3 break-words text-sm text-ink-soft">{entries.join(", ")}</p>
    </section>
  );
}

export function AccountDetails({ id }: { id: string }) {
  const router = useRouter();
  const { state, hydrated, error: workspaceError } = useCrm();
  const [documents, setDocuments] = useState(false);
  const activityTabs = useRef<{ open: (tab: "Notes" | "Emails") => void }>(null);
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
    ["Company site", account.site],
    ["Phone", account.phone && <a href={`tel:${account.phone}`} className="text-forest hover:underline">{account.phone}</a>],
    ["Company number", account.number],
    ["Company type", account.type ? customerTypeLabels[account.type] : undefined],
    ["Industry", account.industry],
    ["Ownership", account.ownership],
    ["Email", account.email && <a href={`mailto:${account.email}`} className="text-forest hover:underline">{account.email}</a>],
  ] as const;

  // Older records may only have a company name.
  const name = account.name.trim().toLowerCase();
  const ambiguous = directory?.some((other) => other.id !== id && other.name.trim().toLowerCase() === name);
  const uniqueName = directory && !ambiguous && name ? name : undefined;
  const matches = (row: { company?: string }) => !!uniqueName && row.company?.trim().toLowerCase() === uniqueName;
  const contacts = state.customers.filter((contact) => contact.contactDetails?.linkedCompanyIds?.includes(id) || (!contact.contactDetails?.linkedCompanyIds?.length && matches(contact)));
  const contactIds = new Set(contacts.map((contact) => contact.id));
  const orders = state.orders.filter((order) => order.companyId ? order.companyId === id : contactIds.has(order.customerId));
  const deals = state.deals.map(pipelineDeal).filter((row) =>
    row.details?.linkedCompanyIds?.length ? row.details.linkedCompanyIds.includes(id) :
      row.details?.linkedContactIds?.some(contactId => contactIds.has(contactId)) || matches(row));
  const relatedRecords = directory === null || workspaceError ? (
      <p role="alert" className="card p-5 text-sm text-clay">Some linked records could not be loaded.</p>
    ) : !hydrated || !directory ? (
      <p role="status" className="card p-5 text-sm text-muted">Loading associated records...</p>
    ) : (
      <>
        {ambiguous && <p className="text-sm text-muted">Companies share this name. Showing explicitly linked records only.</p>}
        <CompanyContacts company={account} contacts={contacts} />
        <CompanyRecords companyId={id} kind="deals" rows={deals}
          addAction={<AddRelatedDeal related={deals.map(row => ({ id: row.id, name: row.name, detail: dealStageLabel(row.stage) }))} origin={{ kind: "company", id, name: account.name, associations: contacts.map(row => ({ id: row.id, name: row.name, detail: row.email })) }} />}
          fields={(row) => [row.name, dealStageLabel(row.stage), row.details?.deal?.contactName]}>
          {(row) => (
            <>
              <div className="flex items-center justify-between gap-2">
              <Link href={row.href} className="min-w-0 break-words font-semibold text-forest hover:underline">{row.name}</Link>
              <DealActions deal={row} />
            </div>
              {row.details?.deal?.contactName && <p>{row.details.deal.contactName}</p>}
              <DealLineItems details={row.details} />
              <p className="text-muted"><span className="capitalize">{dealStageLabel(row.stage)}</span> &middot; {currency(row.value)}</p>
            </>
          )}
        </CompanyRecords>
        <CompanyTickets orderIds={orders.map(order => order.id)} key={id} companyId={id} companyName={account.name} />
        <RecordSamples company={account} companyId={id} contacts={contacts} />
        <RelatedPayments orders={orders} />
        <CompanyRecords companyId={id} kind="orders" rows={orders} addAction={<AddRelatedOrder companyId={id} orders={orders} customerIds={Array.from(contactIds)} />}
          fields={(order) => [order.number, order.customerName, order.status]}>
          {(order) => (
            <>
              <RelatedHeading actions={<AdminOrderActions compact order={order} />}><Link href={`/orders/${encodeURIComponent(order.id)}`} className="font-semibold text-forest hover:underline">{order.number}</Link></RelatedHeading>
              <p>{order.customerName}</p>
              <p className="text-muted"><span className="capitalize">{order.status}</span> &middot; {currency(order.total)}</p>
            </>
          )}
        </CompanyRecords>
      </>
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
    if (!contactIds.has(other.id) && other.email) emails.delete(other.email.trim().toLowerCase());
  }
  if (!directory || !hydrated || workspaceError) emails.clear();
  const company = { activityTabs, account, contacts, deals, records, emails, uniqueName, quickKind, closeQuickAction: () => setQuickKind(undefined) };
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
    <RecordOverview onDocuments={() => setDocuments(true)} timeline={<AllActivities company={company} />} relatedRecords={relatedRecords}>
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-1 rounded-t-[15px] border-b border-line bg-mint px-3 py-2">
            <Link className="inline-flex items-center gap-1 text-sm font-semibold text-forest" href="/accounts">
              <ChevronLeft className="size-4" /> Companies
            </Link>
            <AccountActions compact account={account} onUpdated={saved => {
              setAccount(saved);
              setDirectory(rows => rows?.map(row => row.id === saved.id ? saved : row) ?? rows);
            }} onDeleted={() => router.push("/accounts")} />
          </div>
          <div className="p-4">
            <h1 className="flex items-start gap-2 text-lg font-bold leading-tight text-forest [overflow-wrap:anywhere]">
              <Building2 className="size-8 shrink-0 rounded-full bg-forest p-2 text-white" />{account.name}
            </h1>
            {account.website && <div className="mt-1 text-sm font-medium text-forest [overflow-wrap:anywhere]">
              {/^https?:\/\//i.test(account.website) ? (
                <a href={account.website} target="_blank" rel="noreferrer" className="hover:underline">
                  {account.website.replace(/^https?:\/\//i, "")} <ExternalLink className="inline size-3" />
                </a>
              ) : account.website}
            </div>}
          </div>
          <div className="grid gap-1 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
            {account.industry && <p><span className="text-muted">Industry: </span>{account.industry}</p>}
            {account.phone && <a href={"tel:" + account.phone} className="hover:underline">{account.phone}</a>}
            {account.email && <a href={"mailto:" + account.email} className="hover:underline">{account.email}</a>}
          </div>
          <QuickActions activityTabs={activityTabs} setQuickKind={setQuickKind} setDocuments={setDocuments} />
        </section>
        <details open className="card p-5">
          <summary className="cursor-pointer font-semibold">About this company</summary>
          {!info.length && <p className="mt-3 text-sm text-muted">No company details recorded yet.</p>}
          <dl className="mt-2 divide-y divide-line">
            {info.map(([label, value]) => (
              <div key={label} className="py-2.5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
        <AddressDetails title="Billing address" address={account.billingAddress} />
        <AddressDetails title="Shipping address" address={account.shippingAddress} />
    </RecordOverview>
  );
}
