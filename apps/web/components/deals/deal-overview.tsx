"use client";
import { RelatedHeading } from "@/components/ui/related-heading";
import { CustomerActions } from "@/components/customers/customer-actions";
import { AccountActions } from "@/components/accounts/account-actions";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useState, type ReactNode } from "react";
import { dealStageLabel } from "@/lib/deals";
import Link from "next/link";
import { Building2, ChevronLeft, Handshake, Plus, UserRound } from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import type { BusinessAccount, Lead, SalesActivityKind } from "@herbal/types";
import { QuickActions, RecordOverview } from "@/components/accounts/record-overview";
import { dealTimelineRecords } from "@/lib/deals";
import { CompanyRecords } from "@/components/accounts/company-records";
import { CompanyTickets } from "@/components/accounts/company-tickets";
import { AllActivities } from "@/components/activity/all-activities";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { DealRecordDrawer } from "./deal-record-drawer";
import { Modal } from "@/components/ui/modal";
import { associateDeal, listBusinessAccounts } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const normalize = (value?: string) => value?.trim().toLowerCase() ?? "";
type Kind = "contact" | "company";

export function DealOverview({ record, source, onChange, children }: {
  record: Lead;
  source: "deal" | "lead";
  onChange: (record: Lead) => void;
  children: ReactNode;
}) {
  const { directory, onCompany, onCompanyDeleted } = useDealDirectory();
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const [documents, setDocuments] = useState(false);
  const title = source === "lead" || record.details?.deal ? record.name : record.company?.trim() || record.name;
  const deal = { kind: source, id: record.id, name: title, email: record.email, createdAt: record.createdAt };
  if (documents) return (
    <div className="space-y-4">
      <button className="btn-secondary" onClick={() => setDocuments(false)}>Back to overview</button>
      <h1 className="section-title">{title} &middot; Documents</h1>
      <DocumentsWorkspace scope={{ kind: source, id: record.id, name: title }} />
    </div>
  );

  const related = <DealRelatedRecords onCompanyDeleted={onCompanyDeleted} onCompany={onCompany} record={record} source={source} onChange={onChange} directory={directory} />;
  const scope = {
    dealDetails: record.details, deal, records: new Set([`${source}:${record.id}`, ...dealTimelineRecords(record), ...(record.details?.convertedLeadId ? [`lead:${record.details.convertedLeadId}`] : [])]), emails: new Set(record.email ? [normalize(record.email)] : []),
    quickKind, closeQuickAction: () => setQuickKind(undefined),
  };
  return (
    <RecordOverview deal timeline={<AllActivities company={scope} />} relatedRecords={related}>
      <section className="card">
        <div className="border-b border-line px-3 py-3">
          <Link href="/deals" className="inline-flex items-center gap-1 text-sm font-semibold text-forest">
            <ChevronLeft className="size-4" /> Deals
          </Link>
        </div>
        <div className="space-y-2 p-4 text-sm text-ink-soft">
          <h1 className="flex items-start gap-2 text-lg font-bold leading-tight text-ink [overflow-wrap:anywhere]">
            <Handshake className="mt-0.5 size-5 shrink-0 text-forest" />{title}
          </h1>
          <p>Amount <strong className="text-ink">{currency(record.value)}</strong></p>
          <p>Close date {formatDate(record.actualCloseAt ?? record.expectedCloseAt)}</p>
          <p>Pipeline <span className="chip bg-paper">Sales Pipeline</span></p>
          <p>Pipeline stage <span className="chip bg-mint text-forest">{dealStageLabel(record.stage)}</span></p>
        </div>
        <QuickActions setQuickKind={setQuickKind} setDocuments={setDocuments} />
      </section>
      {children}
    </RecordOverview>
  );
}

export function useDealDirectory() {
  const [directory, setDirectory] = useState<BusinessAccount[] | null>();
  useEffect(() => {
    let active = true;
    listBusinessAccounts().then(({ data }) => {
      if (active) setDirectory(data);
    }).catch(() => { if (active) setDirectory(null); });
    return () => { active = false; };
  }, []);

  function onCompany(row: BusinessAccount) {
    setDirectory(previous => [row, ...(previous ?? []).filter(item => item.id !== row.id)]);
  }
  return { directory, onCompany, onCompanyDeleted: (id: string) => setDirectory(rows => rows?.filter(row => row.id !== id) ?? rows) };
}

export function primaryDealCompany(record: Lead, directory?: BusinessAccount[] | null) {
  const matches = directory?.filter(row => record.company && normalize(row.name) === normalize(record.company)) ?? [];
  return matches.find(row => record.details?.linkedCompanyIds?.includes(row.id)) ?? (matches.length === 1 ? matches[0] : undefined);
}

export function DealRelatedRecords({ record, source, onChange, directory, onCompany, onCompanyDeleted }: {
  onCompanyDeleted: (id: string) => void;
  onCompany: (row: BusinessAccount) => void;
  record: Lead;
  source: "deal" | "lead";
  onChange: (record: Lead) => void;
  directory?: BusinessAccount[] | null;
}) {
  const { state, user, reloadWorkspace } = useCrm();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<Kind>();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const companyName = normalize(record.company);
  const contactName = source === "deal" ? normalize(record.details?.deal?.contactName) : "";
  const matches = directory?.filter((row) => companyName && normalize(row.name) === companyName) ?? [];
  const primary = primaryDealCompany(record, directory);
  const companyIds = new Set(record.details?.linkedCompanyIds);
  if (primary) companyIds.add(primary.id);
  const contactIds = new Set(record.details?.linkedContactIds);
  const named = state.customers.filter((row) => contactName && normalize(row.name) === contactName &&
    (!companyName || normalize(row.company) === companyName || (primary && row.contactDetails?.linkedCompanyIds?.includes(primary.id))));
  if (!contactIds.size && named.length === 1) contactIds.add(named[0].id);
  const contacts = state.customers.filter((row) => contactIds.has(row.id));
  const companies = (directory ?? []).filter((row) => companyIds.has(row.id));
  const isDeal = source === "deal";
  const ticketCompany = primary ?? (companies.length === 1 ? companies[0] : undefined);
  const ticketContacts = new Set(contactIds);
  if (!ticketContacts.size && !contactName && ticketCompany) {
    for (const row of state.customers) {
      const ids = row.contactDetails?.linkedCompanyIds;
      if (ids?.length ? ids.includes(ticketCompany.id) :
        matches.length === 1 && normalize(row.company) === normalize(ticketCompany.name)) ticketContacts.add(row.id);
    }
  }
  const ticketOrderIds = state.orders.filter(order => ticketContacts.has(order.customerId)).map(order => order.id);

  const linked = adding === "contact" ? contactIds : companyIds;
  const records = adding === "contact" ? state.customers : directory ?? [];
  const options = records.filter(row => !linked.has(row.id));
  const query = normalize(search);
  const results = options.filter((row) =>
    [row.name, row.email, row.phone, "company" in row ? row.company : undefined]
      .some((field) => normalize(field).includes(query)) ||
    (/^[+\d ()-]+$/.test(query) && !!query.match(/\d/) &&
      row.phone?.replace(/\D/g, "").includes(query.replace(/\D/g, "")))
  );

  function addButton(kind: Kind) {
    if (source === "lead" && !hasAdminAccess(user?.role)) return null;
    return (
      <button type="button" aria-label={`Add ${kind}`} className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
        onClick={() => { setError(""); setSearch(""); setSelected([]); setAdding(kind); }}>
        <Plus className="size-4" /> Add
      </button>
    );
  }

  return (
    <>
      <CompanyRecords kind="contacts" rows={contacts} addAction={addButton("contact")}
        emptyText={named.length > 1 ? "Several contacts match the name on this deal." : undefined}
        fields={(row) => [row.name, row.email, row.phone, row.company]}>
        {(row) => <>
          <RelatedHeading actions={<CustomerActions compact customer={row} />}>
          <Link href={`/customers/${encodeURIComponent(row.id)}`} className="flex items-center gap-2 font-semibold text-forest hover:underline">
            <UserRound className="size-4 shrink-0" />{row.name}
          </Link>
          </RelatedHeading>
          {row.contactDetails?.title && <p>{row.contactDetails.title}</p>}
          {row.email && <a className="block hover:underline" href={`mailto:${row.email}`}>{row.email}</a>}
          {row.phone && <a className="block hover:underline" href={`tel:${row.phone}`}>{row.phone}</a>}
        </>}
      </CompanyRecords>
      <CompanyRecords kind="companies" rows={companies} addAction={addButton("company")}
        emptyText={directory === undefined ? "Loading companies..." : directory === null ? "Could not load companies." :
          matches.length > 1 ? (source === "deal" ? "Several companies match the name on this deal." : "Several companies match. Select a company with Add.") : undefined}
        fields={(row) => [row.name, row.website, row.email, row.phone]}>
        {(row) => <>
          <RelatedHeading actions={<AccountActions compact account={row} onUpdated={onCompany} onDeleted={() => onCompanyDeleted(row.id)} />}>
          <Link href={`/accounts/${encodeURIComponent(row.id)}`} className="flex items-center gap-2 font-semibold text-forest hover:underline">
            <Building2 className="size-4 shrink-0" />{row.name}
          </Link>
          </RelatedHeading>
          {row.id === primary?.id && <span className="chip bg-mint text-forest">Primary</span>}
          {row.website && <p>{row.website}</p>}
          {row.email && <a className="block hover:underline" href={`mailto:${row.email}`}>{row.email}</a>}
          {row.phone && <a className="block hover:underline" href={`tel:${row.phone}`}>{row.phone}</a>}
        </>}
      </CompanyRecords>
      {isDeal ? <CompanyTickets label="Tickets" key={record.id} deal orderIds={ticketOrderIds}
        companyId={ticketCompany?.id} companyName={ticketCompany?.name ?? record.company ?? ""}
        contactName={record.details?.deal?.contactName} /> :
        primary && <CompanyTickets label="Tickets" key={primary.id} companyId={primary.id} companyName={primary.name} />}
      {adding && isDeal && <DealRecordDrawer kind={adding} record={record} directory={directory}
        company={primary ?? (companies.length === 1 ? companies[0] : undefined)}
        linked={adding === "company" ? new Set(record.details?.linkedCompanyIds) : new Set(record.details?.linkedContactIds)}
        onCompany={onCompany} onChange={onChange} close={() => setAdding(undefined)} />}
      {adding && !isDeal && <Modal open title={`Add ${adding}`} size="sm" onClose={() => { if (!saving) setAdding(undefined); }}>
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          if (!selected.length || saving) return;
          setSaving(true);
          setError("");
          try {
            for (const target of selected) {
              onChange(await associateDeal(record.id, source, adding, target));
              setSelected(ids => ids.filter(id => id !== target));
            }
            setAdding(undefined);
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not save association.");
          } finally {
            void reloadWorkspace();
            setSaving(false);
          }
        }}>
          <label className="block">
            <span className="label">{adding === "contact" ? "Search contacts" : "Search companies"}</span>
            <input autoFocus type="search" className="input w-full" value={search}
              placeholder="Name, email or phone" onChange={(event) => {
                setSearch(event.target.value);
                setSelected([]);
              }} />
          </label>
          <fieldset disabled={saving} className="max-h-64 space-y-2 overflow-y-auto">
            <legend className="sr-only">Select a {adding}</legend>
            {results.map((row) => (
              <label key={row.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 hover:bg-paper">
                <input type="radio" name="target" value={row.id} checked={selected.includes(row.id)} onChange={() => setSelected([row.id])} />
                <span className="min-w-0 break-words text-sm">
                  <strong className="block">{row.name}</strong>
                  <span className="text-muted">{["company" in row && row.company, row.email, row.phone].filter(Boolean).join(" / ") || row.id}</span>
                </span>
              </label>
            ))}
            {!results.length && <p role="status" className="text-sm text-muted">
              {options.length ? "No matches found." : "No more records available."}
            </p>}
          </fieldset>
          {error && <p role="alert" className="text-sm text-clay">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => setAdding(undefined)}>Cancel</button>
            <button className="btn-primary" disabled={saving || !selected.length}>
              {saving ? "Adding..." : selected.length > 1 ? `Add selected (${selected.length})` : `Add ${adding}`}
            </button>
          </div>
        </form>
      </Modal>}
    </>
  );

}
