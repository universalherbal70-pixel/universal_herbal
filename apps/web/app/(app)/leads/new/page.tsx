import { Suspense } from "react";
import { CreateLeadForm } from "@/components/leads/create-lead-form";

export default function NewLeadPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading lead form…</p>}>
      <CreateLeadForm />
    </Suspense>
  );
}
