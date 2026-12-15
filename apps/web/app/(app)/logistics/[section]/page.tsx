import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { logisticsSections } from "@herbal/config";

type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ search?: string }> };
const formerSections = {
  dispatch: "sales-dispatch",
  challans: "sales-dispatch",
  shipments: "sales-dispatch",
  transporters: "sales-dispatch",
  "sales-returns": "customer-returns",
} as const;

export function generateStaticParams() {
  return [...Object.keys(formerSections), ...Object.keys(logisticsSections)].map((section) => ({ section }));
}

export default function LogisticsSectionPage(props: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading logistics…</p>}>
      <LogisticsSectionContent {...props} />
  </Suspense>;
}

async function LogisticsSectionContent({ params, searchParams }: Props) {
  const { section } = await params;
  const target = Object.hasOwn(formerSections, section) ? formerSections[section as keyof typeof formerSections] : section;
  if (target === "customer-returns") redirect("/inventory/adjustments-returns");
  if (!Object.hasOwn(logisticsSections, target)) notFound();
  const query = new URLSearchParams({ section: target });
  const { search } = await searchParams;
  if (search) query.set("search", search);
  return redirect(`/logistics?${query}`);
}
