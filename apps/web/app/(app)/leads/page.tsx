import { Suspense } from "react";
import { redirect } from "next/navigation";

type Props = { searchParams: Promise<{ source?: string | string[] }> };

export default function LeadsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deals...</p>}>
      <RedirectToDeals searchParams={searchParams} />
    </Suspense>
  );
}

async function RedirectToDeals({ searchParams }: Props) {
  const { source } = await searchParams;
  return redirect(typeof source === "string" && source ? `/deals?source=${encodeURIComponent(source)}` : "/deals");
}
