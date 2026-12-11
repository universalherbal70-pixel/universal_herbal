"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { qualityControlSections } from "@herbal/config";
import { QualityWorkspace, type QualitySection } from "@/components/quality/quality-workspace";
import { PageHeader } from "@/components/ui/page-header";

export default function QualityControlPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Quality Control" />}><QualityDashboard /></Suspense>;
}

function QualityDashboard() {
  const requested = useSearchParams().get("section");
  const section = requested && Object.hasOwn(qualityControlSections, requested) ? requested as QualitySection : "incoming-inspection";
  return <QualityWorkspace key={section} section={section} />;
}
