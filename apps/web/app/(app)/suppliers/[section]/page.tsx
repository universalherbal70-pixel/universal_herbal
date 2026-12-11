import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { suppliersSections } from "@herbal/config";

const formerSections = { manufacturers: "products", principals: "products", "price-lists": "products", performance: "list" } as const;

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return [...Object.keys(suppliersSections), ...Object.keys(formerSections)].map((section) => ({ section }));
}

export default function SuppliersSectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading suppliers…</p>}>
    <SuppliersSectionContent params={params} />
  </Suspense>;
}

async function SuppliersSectionContent({ params }: Props) {
  const { section } = await params;
  const target = Object.hasOwn(formerSections, section) ? formerSections[section as keyof typeof formerSections] : section;
  if (!Object.hasOwn(suppliersSections, target)) notFound();
  return redirect(target === "list" ? "/suppliers" : `/suppliers?section=${encodeURIComponent(target)}`);
}
