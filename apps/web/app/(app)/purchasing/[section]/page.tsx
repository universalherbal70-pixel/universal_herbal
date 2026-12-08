import { notFound } from "next/navigation";
import { Suspense } from "react";
import { purchasingNavigation } from "@herbal/config";
import { purchasingRecordKinds } from "@herbal/types";
import { GoodsReceipts } from "@/components/inventory/goods-receipts";
import { PurchasingRecords } from "@/components/inventory/purchasing-records";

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
  if (section === "goods-receipts") return <GoodsReceipts />;
  const kind = purchasingRecordKinds.find((item) => item === section);
  const item = purchasingNavigation.items.find(({ href }) => href === `/purchasing/${section}`);
  if (!kind || !item) notFound();
  return <PurchasingRecords key={kind} kind={kind} title={item.label} />;
}
