"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { batchExpirySections } from "@herbal/config";
import { BatchExpiryWorkspace, type BatchExpirySection } from "@/components/batches/batch-expiry-workspace";
import { PageHeader } from "@/components/ui/page-header";

export default function BatchExpiryPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Batch & Expiry" />}><BatchDashboard /></Suspense>;
}

function BatchDashboard() {
  const requested = useSearchParams().get("section");
  const section = requested && Object.hasOwn(batchExpirySections, requested) ? requested as BatchExpirySection : "batch-list";
  return <BatchExpiryWorkspace key={section} section={section} />;
}
