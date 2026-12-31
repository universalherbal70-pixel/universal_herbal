"use client";

import { hasAdminAccess } from "@herbal/types";
import { useRouter, useSearchParams } from "next/navigation";
import { CreateLeadForm } from "@/components/leads/create-lead-form";
import { useToast } from "@/components/ui/toast";
import { LeadPhones } from "@/components/leads/lead-phones";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { leadStatusLabel } from "@/lib/lead-status";
import Link from "next/link";
import { currency, formatDate } from "@herbal/shared";
import type { Lead } from "@herbal/types";
import { RecordDocumentTabs } from "@/components/documents/record-document-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { getDeal, getLead, updateDealValue } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";
import { dealStageLabel, dealTypeLabels } from "@/lib/deals";
import { DealOverview } from "@/components/deals/deal-overview";
import { LeadStockDetails } from "@/components/leads/lead-stock-details";

export function LeadDetails({ id, dealView = false, pipelineView = false }: { id: string; dealView?: boolean; pipelineView?: boolean }) {
  const { state, user, reloadWorkspace, deleteLead } = useCrm();
  const router = useRouter();
  const { toast } = useToast();
  const canManage = !dealView && hasAdminAccess(user?.role);
  const editing = useSearchParams().get("edit") === "1";
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function removeLead() {
    if (!canManage || deleting || !confirmDelete) return;
    setDeleting(true);
    try {
      await deleteLead(id);
      toast({ title: "Lead deleted" });
      router.replace("/deals");
    } catch (cause) {
      toast({ title: "Could not delete lead", description: cause instanceof Error ? cause.message : "Try again." });
      setDeleting(false);
    }
  }
  const [lead, setLead] = useState<Lead>();
  const [error, setError] = useState("");
  const [editingValue, setEditingValue] = useState(false);
  const [savingValue, setSavingValue] = useState(false);
  const [valueError, setValueError] = useState("");
  const saving = useRef(false);

  async function saveValue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const fields = new FormData(event.currentTarget);
    const probability = String(fields.get("probability") ?? "");
    saving.current = true;
    setSavingValue(true);
    setValueError("");
    try {
      const updated = await updateDealValue(id, Number(fields.get("value")), probability === "" ? null : Number(probability));
      setLead(updated);
      setEditingValue(false);
      void reloadWorkspace();
    } catch (caught) {
      setValueError(caught instanceof Error ? caught.message : "Could not save the deal value.");
    } finally {
      saving.current = false;
      setSavingValue(false);
    }
  }

  useEffect(() => {
    let current = true;
    (dealView ? getDeal : getLead)(id).then((record) => {
      if (current) setLead(record);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : `Could not load the ${dealView ? "deal" : "lead"}.`);
    });
    return () => { current = false; };
  }, [id, dealView]);

  const section = dealView ? "Deals" : "Leads";
  const back = <Link href="/deals" className="btn-secondary">Back to Deals</Link>;
  if (error) return <div className="space-y-4"><PageHeader eyebrow={`Sales / ${section}`} title={dealView ? "Deal" : "Lead"} actions={back} /><p role="alert" className="text-sm text-clay">{error}</p></div>;
  if (!lead) return <p role="status" className="text-sm text-muted">Loading {dealView ? "deal" : "lead"}...</p>;

  if (canManage && editing) return <CreateLeadForm initial={lead} onSaved={setLead} />;

  const details = lead.details;
  const deal = details?.deal;
  const showDeal = dealView || Boolean(deal);
  const address = details?.address;
  const addressLine = [address?.building, address?.line1, address?.city || lead.city, address?.state, address?.postalCode, address?.country].filter(Boolean).join(", ");
  const coordinates = [address?.latitude, address?.longitude].filter((value) => value !== undefined).join(", ");
  const owner = lead.ownerId === user?.id ? user.name : state.insights.team.find(({ id }) => id === lead.ownerId)?.name;
  const fields = [
    ["Lead owner", owner ?? (lead.ownerId ? "Owner unavailable" : "Unassigned")],
    ["Company", lead.company],
    ["Title", details?.title],
    ["Email", lead.email],
    ["Contact numbers", <LeadPhones key="phones" phone={lead.phone} mobile={lead.details?.mobile} />],
    ["Fax", details?.fax],
    ["Website", details?.website && /^https?:\/\//i.test(details.website) ? <a href={details.website} target="_blank" rel="noreferrer" className="text-forest hover:underline">{details.website}</a> : details?.website],
    ["Source", leadSourceLabels[lead.source]],
    ["Stage", leadStatusLabel(lead.stage)],
    ["Industry", details?.industry],
    ["Employees", details?.employees?.toLocaleString("en-IN")],
    ["Annual revenue", details?.annualRevenue === undefined ? undefined : currency(details.annualRevenue)],
    ["Rating", details?.rating],
    ["Email opt out", details?.emailOptOut === undefined ? undefined : details.emailOptOut ? "Yes" : "No"],
    ["Skype ID", details?.skypeId],
    ["Secondary email", details?.secondaryEmail],
    ["Estimated deal value", currency(lead.value)],
    ["Win probability", lead.probability == null ? "Probability missing" : `${lead.probability}%`],
  ] as const;
  const dealFields = [
    ["Deal owner", owner ?? (lead.ownerId ? "Owner unavailable" : "Unassigned")],
    [lead.stage === "won" || lead.stage === "lost" ? "Deal value" : "Open pipeline value", currency(lead.value)],
    ["Account name", lead.company],
    ["Closing date", formatDate(lead.expectedCloseAt)],
    ["Stage", dealStageLabel(lead.stage)],
    ["Probability", lead.probability == null ? "Probability missing" : `${lead.probability}%`],
    ["Type", deal?.type ? dealTypeLabels[deal.type] : undefined],
    ["Weighted forecast value", lead.stage === "won" ? currency(lead.value) : lead.stage === "lost" ? currency(0) : lead.probability == null ? "Probability missing" : currency(lead.value * lead.probability / 100)],
    ["Next step", deal?.nextStep],
    ["Campaign source", deal?.campaignSource],
    ["Source", leadSourceLabels[lead.source]],
    ["Contact name", deal?.contactName],
  ] as const;

  const information = (
    <>
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title">{showDeal ? "Deal" : "Lead"} information</h2>
            {canManage && !confirmDelete && (
              <div className="flex flex-wrap gap-2">
                <button className="btn-secondary text-clay" onClick={() => setConfirmDelete(true)}>Delete lead</button>
              </div>
            )}
            {canManage && confirmDelete && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-sm text-clay">Permanently delete {lead.name}?</p>
                <button className="btn-secondary" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button>
                <button className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeLead()}>
                  {deleting ? "Deleting..." : "Confirm delete"}
                </button>
              </div>
            )}
            {dealView && !editingValue && <button type="button" className="btn-secondary" onClick={() => setEditingValue(true)}>Edit deal value</button>}
          </div>
          {dealView && editingValue && (
            <form onSubmit={saveValue} className="mt-3 space-y-3">
              <div className="grid gap-3">
                <label className="text-sm text-muted">Deal value (INR)
                  <input className="input mt-1 w-full" name="value" type="number" min={0} max={2147483647} step={1} required defaultValue={lead.value} disabled={savingValue} />
                </label>
                <label className="text-sm text-muted">Win probability (%)
                  <input className="input mt-1 w-full" name="probability" type="number" min={0} max={100} step={1} defaultValue={lead.probability ?? ""} disabled={savingValue} />
                </label>
              </div>
              {valueError && <p role="alert" className="text-sm text-clay">{valueError}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary" disabled={savingValue}>{savingValue ? "Saving…" : "Save deal value"}</button>
                <button type="button" className="btn-secondary" disabled={savingValue} onClick={() => { setValueError(""); setEditingValue(false); }}>Cancel</button>
              </div>
            </form>
          )}
          <dl className={pipelineView ? "mt-3" : "mt-3 grid gap-x-6 md:grid-cols-2"}>
            {(showDeal ? dealFields : fields).map(([label, value]) => (
              <div key={label} className={pipelineView ? "space-y-1 border-b border-line/70 py-2.5 text-sm" : "grid grid-cols-2 gap-3 border-b border-line/70 py-3 text-sm"}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="min-w-0 break-words text-ink">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
        {!showDeal && details?.requestedItem && <LeadStockDetails leadId={lead.id} requestedItem={details.requestedItem} quantity={details.requestedQuantity} />}
        {!showDeal ? <section className="card p-5">
          <h2 className="section-title">Address information</h2>
          <p className="mt-3 break-words text-sm text-ink-soft">{addressLine || "No address entered."}</p>
          {coordinates ? <p className="mt-1 text-sm text-muted">{coordinates}</p> : null}
        </section> : null}
        {lead.notes ? <section className="card p-5"><h2 className="section-title">{showDeal ? "Description" : "Notes"}</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink-soft">{lead.notes}</p></section> : null}
    </>
  );

  if (pipelineView) return (
    <div className="flex h-full min-h-0 flex-col">
      {canManage && (
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          <Link className="btn-secondary" href={`/leads/${encodeURIComponent(id)}?edit=1`}>Edit Details</Link>
          <Link className="btn-primary" href={`/leads/${encodeURIComponent(id)}/convert`}>Convert</Link>
        </div>
      )}
      <DealOverview record={lead} source={dealView ? "deal" : "lead"} onChange={setLead}>
        {information}
      </DealOverview>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Sales / ${section}`}
        title={showDeal ? lead.name : [details?.salutation, lead.name].filter(Boolean).join(" ")}
        actions={back}
      />
      <RecordDocumentTabs activityKind={dealView ? "deal" : "lead"} record={{ kind: "deal", id: lead.id, name: showDeal ? lead.name : lead.company?.trim() || lead.name }}>
        {information}
      </RecordDocumentTabs>
    </div>
  );
}
