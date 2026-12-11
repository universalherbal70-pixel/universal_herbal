import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { batchExpirySections } from "@herbal/config";

const formerSections = { "retest-dates": "expiry-alerts", recall: "tracking" } as const;

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return [...Object.keys(batchExpirySections), ...Object.keys(formerSections)].map((section) => ({ section }));
}

export default function BatchExpirySectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading batch &amp; expiry…</p>}>
    <BatchExpirySectionContent params={params} />
  </Suspense>;
}

async function BatchExpirySectionContent({ params }: Props) {
  const { section } = await params;
  const target = Object.hasOwn(formerSections, section) ? formerSections[section as keyof typeof formerSections] : section;
  if (!Object.hasOwn(batchExpirySections, target)) notFound();
  return redirect(target === "batch-list" ? "/batch-expiry" : `/batch-expiry?section=${encodeURIComponent(target)}`);
}
