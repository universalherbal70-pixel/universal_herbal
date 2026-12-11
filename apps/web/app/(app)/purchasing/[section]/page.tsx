import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { purchasingNavigation } from "@herbal/config";
import { purchasingRecordKinds } from "@herbal/types";

export function generateStaticParams() {
  return [...purchasingRecordKinds, "goods-receipts"].map((section) => ({ section }));
}

type PurchasingPageProps = { params: Promise<{ section: string }> };

export default function PurchasingPage({ params }: PurchasingPageProps) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading purchasing...</p>}>
      <PurchasingSection params={params} />
    </Suspense>
  );
}

async function PurchasingSection({ params }: PurchasingPageProps) {
  const { section } = await params;
  const item = purchasingNavigation.items.find(({ href }) => href === `/purchasing/${section}`);
  if (!item) notFound();
  return redirect(section === "requests" ? "/purchasing" : `/purchasing?section=${encodeURIComponent(section)}`);
}
