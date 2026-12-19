import { Suspense } from "react";
import { LeadDetails } from "@/components/leads/lead-details";

type DealProps = { params: Promise<{ id: string }>; searchParams: Promise<{ source?: string }> };

async function DealFromParams({ params, searchParams }: DealProps) {
  const { id } = await params;
  const fromLead = (await searchParams).source === "lead";
  return <LeadDetails key={`${fromLead}:${id}`} id={id} dealView={!fromLead} />;
}

export default function DealPage({ params, searchParams }: DealProps) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deal…</p>}>
      <DealFromParams params={params} searchParams={searchParams} />
    </Suspense>
  );
}
