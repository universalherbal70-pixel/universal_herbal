import { Suspense } from "react";
import { NewDealForm } from "@/components/deals/new-deal-form";

export default function NewDealPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deal form…</p>}>
      <NewDealForm />
    </Suspense>
  );
}
