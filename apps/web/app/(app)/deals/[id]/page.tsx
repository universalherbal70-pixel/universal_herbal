import { Suspense } from "react";
import { DealWorkspace } from "@/components/deals/deal-workspace";

type Props = { params: Promise<{ id: string }> };

async function DealFromParams({ params }: Props) {
  const { id } = await params;
  return <DealWorkspace key={id} id={id} />;
}

export default function DealPage({ params }: Props) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deal...</p>}>
      <DealFromParams params={params} />
    </Suspense>
  );
}
