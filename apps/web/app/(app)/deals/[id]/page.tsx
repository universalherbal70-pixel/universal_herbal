import { Suspense } from "react";
import { LeadDetails } from "@/components/leads/lead-details";

type DealParams = Promise<{ id: string }>;

async function DealFromParams({ params }: { params: DealParams }) {
  const { id } = await params;
  return <LeadDetails key={id} id={id} dealView />;
}

export default function DealPage({ params }: { params: DealParams }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deal…</p>}>
      <DealFromParams params={params} />
    </Suspense>
  );
}
