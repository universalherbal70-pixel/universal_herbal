"use client";
import { RelatedHeading } from "@/components/ui/related-heading";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DealActions } from "@/components/deals/deal-actions";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, Building2, ChevronLeft, Plus } from "lucide-react";
import { AddRelatedOrder } from "@/components/orders/new-order-modal";
import { RelatedPayments } from "@/components/accounts/related-payments";
import { QuickActions, RecordOverview } from "@/components/accounts/record-overview";
import { DealLineItems } from "@/components/deals/deal-products";
import { AddRelatedDeal } from "@/components/deals/new-deal-form";
import { AccountActions } from "@/components/accounts/account-actions";
import { CompanyRecords } from "@/components/accounts/company-records";
import { CompanyTickets } from "@/components/accounts/company-tickets";
import { AllActivities } from "@/components/activity/all-activities";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { CustomerActions } from "./customer-actions";
import { pipelineDeal, dealStageLabel } from "@/lib/deals";
import type { BusinessAccount, SalesActivityKind } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { customerTypeLabels, type Customer } from "@herbal/types";
import { getCustomer, listBusinessAccounts } from "@/lib/api";
import { leadSourceLabels } from "@/lib/lead-sources";
import { useCrm } from "@/lib/crm-store";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { RecordSamples } from "@/components/products/record-samples";
import { CustomerReminderModal } from "@/components/customers/customer-reminder-modal";
const normalize = (text?: string) => text?.trim().toLowerCase() ?? "";

export function CustomerDetail({ id }: { id: string }) {
  const { state, hydrated, user, updateCustomer, reloadWorkspace, error: workspaceError } = useCrm();
  const isAdmin = hasAdminAccess(user?.role);
  const { team } = state.insights;
  const router = useRouter();
  const [directory, setDirectory] = useState<BusinessAccount[] | null>();
  const activityTabs = useRef<{ open: (tab: "Notes" | "Emails") => void }>(null);
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const [addingCompany, setAddingCompany] = useState(false);
  const [documents, setDocuments] = useState(false);
  useEffect(() => {
    let active = true;
    listBusinessAccounts().then(({ data }) => {
      if (active) setDirectory(data);
    }).catch(() => { if (active) setDirectory(null); });
    return () => { active = false; };
  }, []);
  const [reminderOpen, setReminderOpen] = useState(false);

  const cachedCustomer = state.customers.find((item) => item.id === id);
  const [lookup, setLookup] = useState<{ id: string; customer: Customer } | { id: string; error: string }>();
  const result = lookup?.id === id ? lookup : undefined;
  const customer = cachedCustomer ?? (result && "customer" in result ? result.customer : undefined);

  useEffect(() => {
    if (!hydrated || cachedCustomer) return;
    let active = true;
    getCustomer(id).then(
      (customer) => { if (active) setLookup({ id, customer }); },
      (error: unknown) => {
        if (active) setLookup({ id, error: error instanceof Error ? error.message : "Unable to load this customer." });
      },
    );
    return () => { active = false; };
  }, [cachedCustomer, hydrated, id]);

  const orders = useMemo(
    () =>
      state.orders
        .filter((order) => order.customerId === id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.orders, id],
  );

  if (!customer) {
    if (!result || !("error" in result)) {
      return <p role="status" className="card p-5 text-sm text-muted">Loading contact details…</p>;
    }

    return (
      <div className="space-y-4">
        <Link href="/customers" className="btn-ghost text-[11.5px]">
          <ArrowLeft className="size-3.5" /> Back to Contacts
        </Link>
        <EmptyState
          title="Could not load customer"
          description={result.error}
          action={
            <Link href="/customers" className="btn-primary">
              Browse customers
            </Link>
          }
        />
      </div>
    );
  }

  const owner = team.find((member) => member.id === customer.ownerId);
  const ownerName = customer.ownerName ?? owner?.name ?? (customer.ownerId ? "Owner unavailable" : "Unassigned");

  if (documents) return (
    <div className="space-y-4">
      <button className="btn-secondary" onClick={() => setDocuments(false)}>Back to overview</button>
      <h1 className="section-title">{customer.name} &middot; Documents</h1>
      <DocumentsWorkspace scope={{ kind: "contact", id, name: customer.name }} />
    </div>
  );

  const companyName = normalize(customer.company);
  const companies = directory?.filter((row) => companyName && normalize(row.name) === companyName) ?? [];
  const linkedIds = new Set(customer.contactDetails?.linkedCompanyIds);
  if (companies.length === 1) linkedIds.add(companies[0].id);
  const linked = directory?.filter((row) => linkedIds.has(row.id)) ?? [];
  const unresolved = companyName && companies.length !== 1 && directory
    ? customer.company + (companies.length ? " (multiple matches)" : " (no matching company)") : undefined;
  const name = normalize(customer.name);
  const uniqueContact = !!name && !state.customers.some((other) => other.id !== id &&
    normalize(other.name) === name && normalize(other.company) === companyName);
  const deals = state.deals.map(pipelineDeal).filter((row) =>
    row.details?.linkedContactIds?.includes(id) ||
    (!row.details?.linkedContactIds?.length && uniqueContact && normalize(row.company) === companyName && normalize(row.details?.deal?.contactName) === name));
  const email = normalize(customer.email);
  const emails = new Set<string>();
  if (email && directory && hydrated && !workspaceError && !directory.some((row) => normalize(row.email) === email) &&
    !state.customers.some((row) => row.id !== id && normalize(row.email) === email)) emails.add(email);
  const scope = {
    activityTabs, contact: customer, relationshipNotes: customer.notes, deals, emails, records: new Set([`contact:${id}`, ...(customer.contactDetails?.convertedLeadIds ?? []).map((leadId) => `lead:${leadId}`), ...deals.map((deal) => deal.id)]),
    quickKind, closeQuickAction: () => setQuickKind(undefined),
  };
  const address = customer.address;
  const fields = [
    ["Contact owner", ownerName],
    ["Phone", customer.phone && <a href={`tel:${customer.phone}`} className="text-forest hover:underline">{customer.phone}</a>],
    ["Email", customer.email && <a href={`mailto:${customer.email}`} className="text-forest hover:underline">{customer.email}</a>],
    ["Website", customer.website],
    ["Contact type", customerTypeLabels[customer.type]],
    ["Mailing address", [address.line1, address.city || customer.city, address.state || customer.state, address.postalCode, address.country].filter(Boolean).join(", ")],
    ["Tags", customer.tags.join(", ")],
    ["Created", formatDate(customer.createdAt)],
    ["Last order", customer.lastOrderAt && formatDate(customer.lastOrderAt)],
    ["Orders", customer.ordersCount],
    ["Lifetime value", currency(customer.lifetimeValue)],
  ] as const;

  const companyActions = (company: BusinessAccount) => (
    <AccountActions compact account={company}
      onUpdated={saved => setDirectory(rows => rows?.map(row => row.id === saved.id ? saved : row) ?? rows)}
      onUnlink={() => updateCustomer(id, { unlinkCompanyId: company.id })}
      onDeleted={() => {
        setDirectory(rows => rows?.filter(row => row.id !== company.id) ?? rows);
        void reloadWorkspace();
      }} />
  );

  const relatedRecords = (
    <>
      <CompanyRecords kind="companies" rows={linked} fields={(row) => [row.name, row.website, row.email, row.phone]}
        emptyText={directory === undefined ? "Loading companies..." : directory === null ? "Could not load companies." : unresolved}
        addAction={isAdmin ? (
          <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
            onClick={() => setAddingCompany(true)} aria-label="Add company">
            <Plus className="size-4" /> Add
          </button>
        ) : null}>
        {(company) => <>
          <div className="flex flex-wrap items-start justify-between gap-2">
          <Link className="flex items-start gap-2 font-semibold text-forest hover:underline" href={`/accounts/${encodeURIComponent(company.id)}`}>
            <Building2 className="size-4 shrink-0" />{company.name}
          </Link>
          {companyActions(company)}
          </div>
          {company.website && <p>{company.website}</p>}
          {company.email && <a className="block hover:underline" href={`mailto:${company.email}`}>{company.email}</a>}
          {company.phone && <a className="block hover:underline" href={`tel:${company.phone}`}>{company.phone}</a>}
          {company.ownerName && <p>Owner &middot; {company.ownerName}</p>}
        </>}
      </CompanyRecords>
      {linked.length > 0 && unresolved && <p className="text-sm text-muted">{unresolved}</p>}
      {addingCompany && <DealRecordDrawer kind="company" customerId={id} directory={directory} linked={linkedIds} companyActions={companyActions}
        onCompany={row => setDirectory(previous => [row, ...(previous ?? []).filter(item => item.id !== row.id)])}
        close={() => setAddingCompany(false)} />}
      <CompanyRecords kind="deals" rows={deals}
        addAction={<AddRelatedDeal related={deals.map(row => ({ id: row.id, name: row.name, detail: dealStageLabel(row.stage) }))} origin={{ kind: "contact", id, name: customer.name, associations: linked }} />}
        fields={(row) => [row.name, dealStageLabel(row.stage)]}>
        {(row) => <>
          <div className="flex items-center justify-between gap-2">
              <Link href={row.href} className="min-w-0 break-words font-semibold text-forest hover:underline">{row.name}</Link>
              <DealActions deal={row} />
            </div>
          <p className="capitalize">{dealStageLabel(row.stage)} &middot; {currency(row.value)}</p>
          <DealLineItems details={row.details} />
        </>}
      </CompanyRecords>
      {uniqueContact && <CompanyTickets orderIds={orders.map(order => order.id)} companyName={customer.company ?? ""} contactName={customer.name} />}
      <RecordSamples contacts={[customer]} company={linked.length === 1 ? linked[0] : undefined} />
      <RelatedPayments orders={orders} />
      <CompanyRecords kind="orders" rows={orders} addAction={<AddRelatedOrder orders={orders} customerIds={[id]} />} fields={(row) => [row.number, row.status]}>
        {(row) => <>
          <RelatedHeading actions={<AdminOrderActions compact order={row} />}><Link href={`/orders/${encodeURIComponent(row.id)}`} className="font-semibold text-forest hover:underline">{row.number}</Link></RelatedHeading>
          <p>{formatDate(row.createdAt)}</p>
          <p className="capitalize">{row.status} &middot; {currency(row.total)}</p>
        </>}
      </CompanyRecords>
    </>
  );

  return (
    <RecordOverview contact onDocuments={() => setDocuments(true)} timeline={<AllActivities company={scope} />} relatedRecords={relatedRecords}>
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-1 rounded-t-[15px] border-b border-line bg-mint px-3 py-2">
          <Link className="inline-flex items-center gap-1 text-sm font-semibold text-forest" href="/customers">
            <ChevronLeft className="size-4" /> Contacts
          </Link>
          <CustomerActions compact customer={customer} onDeleted={() => router.push("/customers")} />
        </div>
        <div className="flex items-start gap-3 p-4">
          <Avatar initials={customer.initials} name={customer.name} size="sm" />
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <h1 className="text-lg font-bold leading-tight text-forest">{customer.name}</h1>
            {customer.contactDetails?.title && <p className="text-sm">{customer.contactDetails.title}</p>}
            <StatusBadge kind="customer" value={customer.status} />
          </div>
        </div>
        <div className="grid gap-1 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
          {customer.company && <p><span className="text-muted">Company: </span>{customer.company}</p>}
          {customer.phone && <a href={"tel:" + customer.phone} className="hover:underline">{customer.phone}</a>}
          {customer.email && <a href={"mailto:" + customer.email} className="hover:underline">{customer.email}</a>}
        </div>
        <QuickActions activityTabs={activityTabs} setQuickKind={setQuickKind} setDocuments={setDocuments} />
      </section>
      <details open className="card p-5">
        <summary className="cursor-pointer font-semibold">About this contact</summary>
        <dl className="mt-2 divide-y divide-line">
          {fields.map(([label, value]) => value != null && value !== "" && (
            <div key={label} className="py-2.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={() => setReminderOpen(true)} className="btn-secondary mt-3 text-xs">
          <Bell className="size-4" /> Add reminder
        </button>
        {reminderOpen && <CustomerReminderModal customerId={id} customerName={customer.name} onClose={() => setReminderOpen(false)} />}
      </details>
      {customer.contactDetails && <AdditionalContactDetails details={customer.contactDetails} />}

    </RecordOverview>
  );
}

function AdditionalContactDetails({ details }: { details: NonNullable<Customer["contactDetails"]> }) {
  const other = details.otherAddress;
  const fields = [
    ["Title", details.title],
    ["Department", details.department],
    ["Lead source", details.leadSource ? leadSourceLabels[details.leadSource] : undefined],
    ["Mobile", details.mobile],
    ["Other phone", details.otherPhone],
    ["Date of birth", details.dateOfBirth],
    ["Other address", other ? [other.building, other.line1, other.city, other.state, other.postalCode, other.country].filter(Boolean).join(", ") : undefined],
  ].filter(([, value]) => value);

  if (!fields.length) return null;
  return (
    <details className="card p-5">
      <summary className="cursor-pointer font-semibold">Additional contact details</summary>
      <dl className="mt-2 divide-y divide-line">
        {fields.map(([label, value]) => (
          <div key={label} className="py-2.5">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
