import { Suspense } from "react";
import { notFound } from "next/navigation";
import { logisticsSections } from "@herbal/config";
import { LogisticsWorkspace, type LogisticsSection } from "@/components/logistics/logistics-workspace";

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return Object.keys(logisticsSections).map((section) => ({ section }));
}

export default function LogisticsSectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading logistics…</p>}>
    <LogisticsSectionContent params={params} />
  </Suspense>;
}

async function LogisticsSectionContent({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(logisticsSections, section)) notFound();
  return <LogisticsWorkspace key={section} section={section as LogisticsSection} />;
}
