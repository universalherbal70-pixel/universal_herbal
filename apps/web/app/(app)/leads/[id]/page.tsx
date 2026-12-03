import { Suspense } from "react";
import { LeadDetails } from "@/components/leads/lead-details";

type LeadParams = Promise<{ id: string }>;

async function LeadFromParams({ params }: { params: LeadParams }) {
  const { id } = await params;
  return <LeadDetails key={id} id={id} />;
}

export default function LeadPage({ params }: { params: LeadParams }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading lead…</p>}>
      <LeadFromParams params={params} />
    </Suspense>
  );
}
