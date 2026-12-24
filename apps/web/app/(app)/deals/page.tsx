import { Suspense } from "react";
import { SalesPipeline } from "@/components/leads/lead-pipeline";

type Props = { searchParams: Promise<{ source?: string | string[] }> };

export default function DealsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deals...</p>}>
      <FilteredPipeline searchParams={searchParams} />
    </Suspense>
  );
}

async function FilteredPipeline({ searchParams }: Props) {
  const { source } = await searchParams;
  const initialSource = typeof source === "string" ? source : "all";
  return <SalesPipeline key={initialSource} initialSource={initialSource} />;
}
