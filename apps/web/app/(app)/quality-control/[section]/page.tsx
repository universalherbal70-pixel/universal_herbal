import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { qualityControlSections } from "@herbal/config";

const formerSections = { approval: "incoming-inspection", "rejected-batches": "issues", complaints: "issues", "corrective-actions": "issues" } as const;

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return [...Object.keys(qualityControlSections), ...Object.keys(formerSections)].map((section) => ({ section }));
}

export default function QualityControlSectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading quality control…</p>}>
    <QualityControlSectionContent params={params} />
  </Suspense>;
}

async function QualityControlSectionContent({ params }: Props) {
  const { section } = await params;
  const target = Object.hasOwn(formerSections, section) ? formerSections[section as keyof typeof formerSections] : section;
  if (!Object.hasOwn(qualityControlSections, target)) notFound();
  return redirect(target === "incoming-inspection" ? "/quality-control" : `/quality-control?section=${encodeURIComponent(target)}`);
}
