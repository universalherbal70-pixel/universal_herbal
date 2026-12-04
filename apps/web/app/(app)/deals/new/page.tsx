import { Suspense } from "react";
import { CreateDealForm } from "@/components/deals/create-deal-form";

export default function NewDealPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading deal form…</p>}>
      <CreateDealForm />
    </Suspense>
  );
}
