import { Suspense } from "react";
import { QuoteDetail } from "@/components/quotes/quote-detail";

export default function QuoteDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading quote details?</p>}>
      <QuoteDetailsContent params={params} />
    </Suspense>
  );
}

async function QuoteDetailsContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteDetail key={id} id={id} />;
}
