"use client";

import { RecordList } from "@/components/ui/record-list";
import Link from "next/link";
import { CompanyContactAdd } from "@/components/accounts/company-contacts";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { Customer, SampleRequest } from "@herbal/types";
import { CompanyRecords } from "@/components/accounts/company-records";
import { listSampleAssignees, listSampleRequests } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleDate, sampleNumber, sampleWorkflow } from "@/lib/sample-requests";
import { SampleProductAddModal } from "./sample-product-add-modal";

export function groupRequests(requests: SampleRequest[], contacts: Customer[], companyId?: string) {
  const ids = new Set(contacts.map(contact => contact.id));
  const groups = new Map<string, { id: string; items: SampleRequest[] }>();
  for (const item of requests) {
    if (companyId && item.companyId ? item.companyId !== companyId : !ids.has(item.customerId)) continue;
    const id = item.groupId ?? item.id;
    const group = groups.get(id) ?? { id, items: [] };
    group.items.push(item);
    groups.set(id, group);
  }
  return Array.from(groups.values());
}

export function RecordSamples({ contacts, companyId, deal, company, sample }: {
  sample?: SampleRequest;
  company?: import("@herbal/types").BusinessAccount;
  contacts: Customer[];
  companyId?: string;
  deal?: { id: string; companyName?: string; contactId?: string };
}) {
  const { state, user, error: catalogueError } = useCrm();
  const [requests, setRequests] = useState<SampleRequest[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [assignees, setAssignees] = useState<{ id: string; name: string }[]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listSampleRequests(controller.signal).then(
      rows => { if (!controller.signal.aborted) setRequests(rows); },
      () => { if (!controller.signal.aborted) setError(true); },
    );
    return () => controller.abort();
  }, [attempt, sample]);

  async function open() {
    setLoading(true);
    setFailed(false);
    try {
      setAssignees(await listSampleAssignees());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (!requests) return <section className="card p-5">
    <h2 className="section-title">Sample requests</h2>
    {error ? <p role="alert">Could not load sample requests. <button type="button" className="underline"
      onClick={() => { setError(false); setAttempt(attempt + 1); }}>Retry</button></p> : <p role="status">Loading sample requests...</p>}
  </section>;

  const contactIds = new Set(contacts.map(contact => contact.id));
  const scoped = sample ? requests.filter(row => row.customerId === sample.customerId && (row.companyId ?? null) === (sample.companyId ?? null))
    : deal ? requests.filter(row => contactIds.has(row.customerId)) : requests;
  const rows = groupRequests(scoped, contacts, companyId);
  const canAdd = user?.role === "admin";
  return <>
    <CompanyRecords kind="samples" rows={rows}
      fields={({ items }) => [items[0].contactPerson, ...items.flatMap(row =>
        [row.productName, row.productSku, sampleNumber(row.number), sampleWorkflow(row).label])]}
      addAction={!canAdd || (deal && !companyId) ? null : !contacts.length && companyId ?
        company ? <CompanyContactAdd company={company} contacts={contacts} /> : <Link className="text-sm font-semibold text-forest" href={{ pathname: "/customers/new", query: { companyId, dealId: deal?.id } }}>Add contact</Link> :
        <button type="button" aria-label="Add sample request" className="inline-flex items-center gap-1 text-sm font-semibold text-forest"
          disabled={loading} onClick={open}><Plus size={16} />{loading ? "Loading..." : "Add"}</button>}
      emptyText={deal && !companyId ? "Link a company to this deal before requesting samples." :
        contacts.length ? "No sample requests yet." : "Add a contact before requesting samples."}>
      {({ items }) => <>
        <p className="font-semibold">{items[0].contactPerson} &middot; {sampleDate(items[0].requestedOn)}</p>
        <RecordList label="Products" className="divide-y divide-line">
          {items.map(row => <li key={row.id} className="py-2">
            <Link className="font-semibold text-forest hover:underline" href={"/samples/" + encodeURIComponent(row.id)}>
              {row.productName} &middot; {row.quantity}
            </Link>
            <p className="text-xs text-muted">{sampleNumber(row.number)} &middot; {sampleWorkflow(row).label}</p>
          </li>)}
        </RecordList>
      </>}
    </CompanyRecords>
    {failed && <p role="alert">Could not load employees. Try Add again.</p>}
    {assignees && <SampleProductAddModal allowAnother companyId={companyId ?? company?.id ?? sample?.companyId ?? undefined} customers={contacts} products={state.products}
      defaultCustomerId={sample?.customerId ?? deal?.contactId} defaultContact={sample?.contactPerson} companyName={deal?.companyName ?? company?.name ?? sample?.customerName}
      related={rows.map(({ id, items }) => ({
        id,
        name: items.map(item => item.productName).join(", "),
        detail: [sampleNumber(items[0].number), items[0].contactPerson, sampleDate(items[0].requestedOn)].join(" / "),
      }))}
      assignees={assignees} defaultAssignee={user?.id ?? ""} catalogueError={catalogueError}
      onClose={() => setAssignees(undefined)} onSaved={(saved, another) => {
        const ids = new Set(saved.map(item => item.id));
        setRequests([...saved, ...requests.filter(item => !ids.has(item.id))]);
        if (!another) setAssignees(undefined);
      }} />}
  </>;
}
