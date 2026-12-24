"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, Building2, ChevronLeft, MessageSquarePlus, Plus, Send, StickyNote } from "lucide-react";
import { RelatedPayments } from "@/components/accounts/related-payments";
import { QuickActions, RecordOverview } from "@/components/accounts/record-overview";
import { CompanyRecords } from "@/components/accounts/company-records";
import { CompanyTickets } from "@/components/accounts/company-tickets";
import { AllActivities } from "@/components/activity/all-activities";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { Modal } from "@/components/ui/modal";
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
import { useToast } from "@/components/ui/toast";
import { CustomerReminderModal } from "@/components/customers/customer-reminder-modal";
const normalize = (text?: string) => text?.trim().toLowerCase() ?? "";

export function CustomerDetail({ id }: { id: string }) {
  const { state, hydrated, updateCustomer, user } = useCrm();
  const isAdmin = user?.role === "admin";
  const { team } = state.insights;
  const router = useRouter();
  const [directory, setDirectory] = useState<BusinessAccount[] | null>();
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const [addingCompany, setAddingCompany] = useState(false);
  const [linking, setLinking] = useState(false);
  const [documents, setDocuments] = useState(false);
  useEffect(() => {
    let active = true;
    listBusinessAccounts().then(({ data }) => {
      if (active) setDirectory(data);
    }).catch(() => { if (active) setDirectory(null); });
    return () => { active = false; };
  }, []);
  const { toast } = useToast();
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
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
  const noteLines = (customer.notes ?? "").split("\n\n").filter(Boolean);

  const addNote = async () => {
    if (!isAdmin || !note.trim() || savingNote) return;
    const stamped = `${note.trim()} · ${new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date())}`;
    setSavingNote(true);
    try {
      await updateCustomer(customer.id, {
        notes: customer.notes ? `${customer.notes}\n\n${stamped}` : stamped,
      });
      setNote("");
      toast({ title: "Note saved" });
    } catch (caught) {
      toast({ title: "Could not save note", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      setSavingNote(false);
    }
  };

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
  const available = directory?.filter((row) => !linkedIds.has(row.id)) ?? [];
  const unresolved = companyName && companies.length !== 1 && directory
    ? customer.company + (companies.length ? " (multiple matches)" : " (no matching company)") : undefined;
  const name = normalize(customer.name);
  const uniqueContact = !!name && !state.customers.some((other) => other.id !== id &&
    normalize(other.name) === name && normalize(other.company) === companyName);
  const deals = state.deals.map(pipelineDeal).filter((row) =>
    row.details?.linkedContactIds?.includes(id) ||
    (uniqueContact && normalize(row.company) === companyName && normalize(row.details?.deal?.contactName) === name));
  const email = normalize(customer.email);
  const emails = new Set<string>();
  if (email && directory && hydrated && !directory.some((row) => normalize(row.email) === email) &&
    !state.customers.some((row) => row.id !== id && normalize(row.email) === email)) emails.add(email);
  const scope = {
    contact: customer, deals, emails, records: new Set([`contact:${id}`, ...(customer.contactDetails?.convertedLeadIds ?? []).map((leadId) => `lead:${leadId}`), ...deals.map((deal) => deal.id)]),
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
          <Link className="flex items-start gap-2 font-semibold text-forest hover:underline" href={`/accounts/${encodeURIComponent(company.id)}`}>
            <Building2 className="size-4 shrink-0" />{company.name}
          </Link>
          {company.website && <p>{company.website}</p>}
          {company.email && <a className="block hover:underline" href={`mailto:${company.email}`}>{company.email}</a>}
          {company.phone && <a className="block hover:underline" href={`tel:${company.phone}`}>{company.phone}</a>}
          {company.ownerName && <p>Owner &middot; {company.ownerName}</p>}
        </>}
      </CompanyRecords>
      {linked.length > 0 && unresolved && <p className="text-sm text-muted">{unresolved}</p>}
      <Modal open={addingCompany} onClose={() => setAddingCompany(false)} title="Add company" size="sm">
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          const linkCompanyId = String(new FormData(event.currentTarget).get("company") ?? "");
          if (!linkCompanyId || linking) return;
          setLinking(true);
          try {
            await updateCustomer(id, { linkCompanyId });
            setAddingCompany(false);
            toast({ title: "Company added" });
          } catch (error) {
            toast({ title: "Could not add company", description: error instanceof Error ? error.message : undefined, tone: "error" });
          } finally {
            setLinking(false);
          }
        }}>
          <label className="block"><span className="label">Company</span>
            <select required name="company" className="select w-full" defaultValue="">
              <option value="">{!directory ? "Company directory unavailable" : available.length ? "Select a company" : "No more companies available"}</option>
              {available.map((row) => <option key={row.id} value={row.id}>
                {[row.name, row.number || row.email || row.website].filter(Boolean).join(" - ")}
              </option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link className="btn-secondary" href="/accounts/new">Create company</Link>
            <button type="submit" disabled={linking || !available.length} className="btn-primary">{linking ? "Adding..." : "Add company"}</button>
          </div>
        </form>
      </Modal>
      <CompanyRecords kind="deals" rows={deals} fields={(row) => [row.name, dealStageLabel(row.stage)]}>
        {(row) => <>
          <Link href={row.href} className="font-semibold text-forest hover:underline">{row.name}</Link>
          <p className="capitalize">{dealStageLabel(row.stage)} &middot; {currency(row.value)}</p>
        </>}
      </CompanyRecords>
      {uniqueContact && <CompanyTickets companyName={customer.company ?? ""} contactName={customer.name} />}
      <RecordSamples contactIds={[id]} />
      <RelatedPayments orders={orders} />
      <CompanyRecords kind="orders" rows={orders} fields={(row) => [row.number, row.status]}>
        {(row) => <>
          <Link href={`/orders/${encodeURIComponent(row.id)}`} className="font-semibold text-forest hover:underline">{row.number}</Link>
          <p>{formatDate(row.createdAt)}</p>
          <p className="capitalize">{row.status} &middot; {currency(row.total)}</p>
        </>}
      </CompanyRecords>
    </>
  );

  return (
    <RecordOverview contact onDocuments={() => setDocuments(true)} timeline={<AllActivities company={scope} />} relatedRecords={relatedRecords}>
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line px-3 py-2">
          <Link className="inline-flex items-center gap-1 text-sm font-semibold text-forest" href="/customers">
            <ChevronLeft className="size-4" /> Contacts
          </Link>
          <CustomerActions compact customer={customer} onDeleted={() => router.push("/customers")} />
        </div>
        <div className="flex items-start gap-3 p-4">
          <Avatar initials={customer.initials} name={customer.name} size="sm" />
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <h1 className="text-lg font-bold leading-tight text-ink">{customer.name}</h1>
            {customer.contactDetails?.title && <p className="text-sm">{customer.contactDetails.title}</p>}
            <StatusBadge kind="customer" value={customer.status} />
          </div>
        </div>
        <div className="grid gap-1 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
          {customer.company && <p><span className="text-muted">Company: </span>{customer.company}</p>}
          {customer.phone && <a href={"tel:" + customer.phone} className="hover:underline">{customer.phone}</a>}
          {customer.email && <a href={"mailto:" + customer.email} className="hover:underline">{customer.email}</a>}
        </div>
        <QuickActions setQuickKind={setQuickKind} setDocuments={setDocuments} />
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
      <section className="card p-5 [overflow-wrap:anywhere]">
        <div className="flex items-center gap-2">
          <StickyNote className="size-4 text-emerald" />
          <h2 className="section-title">Relationship notes</h2>
        </div>
        <div className="mt-4 space-y-2.5">
          {noteLines.length === 0 ? (
            <EmptyState
              title="A blank page, for now"
              description="No notes have been recorded for this customer."
            />
          ) : (
            noteLines.map((line, index) => (
              <div key={`${line}-${index}`} className="rounded-xl border border-line/60 bg-paper/35 p-3">
                <p className="text-[12px] leading-relaxed text-ink-soft">{line}</p>
              </div>
            ))
          )}
        </div>
        {isAdmin ? <div className="mt-4 rounded-2xl border border-line bg-paper/30 p-3">
          <label htmlFor="note" className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            <MessageSquarePlus className="size-3.5" /> Add a note
          </label>
          <textarea
            id="note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="textarea bg-surface"
            placeholder="Add context for the next conversation…"
          />
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={() => void addNote()} disabled={savingNote || !note.trim()} className="btn-primary text-[11.5px]">
              <Send className="size-3" /> {savingNote ? "Saving…" : "Save note"}
            </button>
          </div>
        </div> : null}
      </section>
    </RecordOverview>
  );
}

function AdditionalContactDetails({ details }: { details: NonNullable<Customer["contactDetails"]> }) {
  const other = details.otherAddress;
  const fields = [
    ["Title", details.title],
    ["Department", details.department],
    ["Vendor", details.vendorName],
    ["Lead source", details.leadSource ? leadSourceLabels[details.leadSource] : undefined],
    ["Mobile", details.mobile],
    ["Other phone", details.otherPhone],
    ["Home phone", details.homePhone],
    ["Fax", details.fax],
    ["Assistant", details.assistant],
    ["Assistant phone", details.assistantPhone],
    ["Date of birth", details.dateOfBirth],
    ["Mailing coordinates", [details.mailingLatitude, details.mailingLongitude].join(", ").replace(/^, $/, "")],
    ["Other address", other ? [other.building, other.line1, other.city, other.state, other.postalCode, other.country].filter(Boolean).join(", ") : undefined],
    ["Other coordinates", other ? [other.latitude, other.longitude].join(", ").replace(/^, $/, "") : undefined],
  ].filter(([, value]) => value);

  if (!fields.length) return null;
  return (
    <section className="card p-5">
      <h3 className="section-title">Additional contact details</h3>
      <dl className="mt-3 space-y-2 text-sm">
        {fields.map(([label, value]) => (
          <div key={label} className="grid grid-cols-2 gap-2">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words text-ink-soft">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
