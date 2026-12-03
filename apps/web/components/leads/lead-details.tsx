"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { currency, leadStageLabels } from "@herbal/shared";
import type { Lead } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { getLead } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";

export function LeadDetails({ id }: { id: string }) {
  const { state, user } = useCrm();
  const [lead, setLead] = useState<Lead>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    getLead(id).then((record) => {
      if (current) setLead(record);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : "Could not load the lead.");
    });
    return () => { current = false; };
  }, [id]);

  const back = <Link href="/leads" className="btn-secondary">Lead pipeline</Link>;
  if (error) return <div className="space-y-4"><PageHeader eyebrow="Sales / Leads" title="Lead" actions={back} /><p role="alert" className="text-sm text-clay">{error}</p></div>;
  if (!lead) return <p role="status" className="text-sm text-muted">Loading lead…</p>;

  const details = lead.details;
  const address = details?.address;
  const addressLine = [address?.building, address?.line1, address?.city || lead.city, address?.state, address?.postalCode, address?.country].filter(Boolean).join(", ");
  const coordinates = [address?.latitude, address?.longitude].filter((value) => value !== undefined).join(", ");
  const owner = lead.ownerId === user?.id ? user.name : state.insights.team.find(({ id }) => id === lead.ownerId)?.name;
  const fields = [
    ["Lead owner", owner ?? (lead.ownerId ? "Owner unavailable" : "Unassigned")],
    ["Company", lead.company],
    ["Title", details?.title],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Fax", details?.fax],
    ["Mobile", details?.mobile],
    ["Website", details?.website && /^https?:\/\//i.test(details.website) ? <a href={details.website} target="_blank" rel="noreferrer" className="text-forest hover:underline">{details.website}</a> : details?.website],
    ["Lead source", leadSourceLabels[lead.source]],
    ["Lead status", leadStageLabels[lead.stage]],
    ["Industry", details?.industry],
    ["Employees", details?.employees?.toLocaleString("en-IN")],
    ["Annual revenue", details?.annualRevenue === undefined ? undefined : currency(details.annualRevenue)],
    ["Rating", details?.rating],
    ["Email opt out", details?.emailOptOut === undefined ? undefined : details.emailOptOut ? "Yes" : "No"],
    ["Skype ID", details?.skypeId],
    ["Secondary email", details?.secondaryEmail],
    ["Estimated deal value", currency(lead.value)],
    ["Win probability", `${lead.probability}%`],
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales / Leads" title={[details?.salutation, lead.name].filter(Boolean).join(" ")} actions={back} />
      <section className="card p-5 sm:p-6">
        <h2 className="section-title">Lead information</h2>
        <dl className="mt-3 grid gap-x-6 md:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className="grid grid-cols-2 gap-3 border-b border-line/70 py-3 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-ink">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="card p-5">
        <h2 className="section-title">Address information</h2>
        <p className="mt-3 break-words text-sm text-ink-soft">{addressLine || "No address entered."}</p>
        {coordinates ? <p className="mt-1 text-sm text-muted">{coordinates}</p> : null}
      </section>
      {lead.notes ? <section className="card p-5"><h2 className="section-title">Notes</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink-soft">{lead.notes}</p></section> : null}
    </div>
  );
}
