import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { warehouseSections } from "@herbal/config";

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return Object.keys(warehouseSections).map((section) => ({ section }));
}

export default function WarehouseSectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status">Loading warehouse...</p>}>
    <WarehouseSectionContent params={params} />
  </Suspense>;
}

async function WarehouseSectionContent({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(warehouseSections, section)) notFound();
  return redirect(`/inventory/warehouses?section=${encodeURIComponent(section)}`);
}
