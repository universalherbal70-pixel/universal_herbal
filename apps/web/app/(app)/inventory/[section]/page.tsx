import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { inventoryStockSections } from "@herbal/config";

type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return Object.keys(inventoryStockSections).map((section) => ({ section }));
}

export default function InventorySectionPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading inventory...</p>}>
    <InventorySectionContent params={params} />
  </Suspense>;
}

async function InventorySectionContent({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(inventoryStockSections, section)) notFound();
  return redirect(`/inventory?section=${encodeURIComponent(section)}`);
}
