"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { purchasingNavigation } from "@herbal/config";
import { purchasingRecordKinds } from "@herbal/types";
import { NavGlyph } from "@/components/icons";
import { GoodsReceipts } from "@/components/inventory/goods-receipts";
import { ProductReturns } from "@/components/inventory/product-returns";
import { PurchaseOrders } from "@/components/inventory/purchase-orders";
import { PurchasingRecords } from "@/components/inventory/purchasing-records";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

const sections = purchasingNavigation.items.map((item) => ({ ...item, id: item.href.split("/").at(-1) ?? "" }));

export default function PurchasingPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Purchasing Dashboard" />}><PurchasingDashboard /></Suspense>;
}

function PurchasingDashboard() {
  const params = useSearchParams();
  const section = params.get("section");
  const search = params.get("search") ?? "";
  const active = sections.find(({ id }) => id === section) ?? sections[0];
  return <PurchasingSection key={JSON.stringify([active.id, search])} active={active} initialSearch={search} />;
}

function PurchasingSection({ active, initialSearch }: { active: (typeof sections)[number]; initialSearch: string }) {
  const recordKind = purchasingRecordKinds.find((kind) => kind === active.id);

  return <div className="min-w-0 space-y-5">
    <section className="chemical-catalogue-hero space-y-5 rounded-[26px] border border-line px-4 py-5 shadow-card sm:px-6">
      <PageHeader eyebrow="ERP" title="Purchasing Dashboard" />
      <nav aria-label="Purchasing dashboard sections" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {sections.map(({ id, label, icon }) => {
          const selected = id === active.id;
          return <Link key={id} href={id === sections[0].id ? "/purchasing" : `/purchasing?section=${id}`}
            scroll={false} aria-current={selected ? "page" : undefined}
            className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition sm:px-3",
              selected ? "border-forest bg-forest text-white shadow-sm" : "border-line bg-surface/90 text-ink-soft hover:border-emerald/40 hover:bg-mint/60")}>
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", selected ? "bg-white/15" : "bg-mint text-forest")}>
              <NavGlyph name={icon} className="size-4" />
            </span>
            {label}
          </Link>;
        })}
      </nav>
    </section>
    <section aria-label={active.label}>
      {recordKind ? <PurchasingRecords kind={recordKind} title={active.label} initialSearch={initialSearch} />
        : active.id === "purchase-orders" ? <PurchaseOrders embedded initialSearch={initialSearch} />
        : active.id === "goods-receipts" ? <GoodsReceipts />
        : active.id === "purchase-returns" ? <ProductReturns supplierOnly embedded />
        : <PurchaseOrders approvalQueue embedded />}
    </section>
  </div>;
}
