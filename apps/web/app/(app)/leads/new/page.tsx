"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CreateDealForm } from "@/components/deals/create-deal-form";
import { CreateLeadForm } from "@/components/leads/create-lead-form";

function CreationForm() {
  const params = useSearchParams();
  return params.get("deal") === "1" ? <CreateDealForm /> : <CreateLeadForm />;
}

export default function NewLeadPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading lead form…</p>}>
      <CreationForm />
    </Suspense>
  );
}
