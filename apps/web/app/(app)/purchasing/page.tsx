"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { purchasingNavigation } from "@herbal/config";
import { purchasingRecordKinds } from "@herbal/types";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { GoodsReceipts } from "@/components/inventory/goods-receipts";
import { ProductReturns } from "@/components/inventory/product-returns";
import { PurchaseOrders } from "@/components/inventory/purchase-orders";
import { PurchasingRecords } from "@/components/inventory/purchasing-records";
import { PageHeader } from "@/components/ui/page-header";
import { listProductReturns, listPurchaseOrders, listPurchasingRecords } from "@/lib/api";
import {
  isOpenPurchaseRequest, isOpenSupplierQuotation, isPurchaseOrderApproved, isPurchaseOrderAwaitingApproval,
  isPurchaseOrderDraft, unlinkedPurchasingSources,
} from "@/lib/purchasing-queues";

const stages = [
  { id: "all", label: "All" },
  { id: "requests", label: "Request" },
  { id: "rfq", label: "RFQ" },
  { id: "supplier-quotations", label: "Quotation" },
  { id: "purchase-orders", label: "Order" },
  { id: "approvals", label: "Approve" },
  { id: "goods-receipts", label: "Shipment / GRN" },
  { id: "purchase-returns", label: "Return" },
] as const;
type Stage = (typeof stages)[number]["id"];
type QueueCounts = Partial<Record<Stage, number>>;
const sectionTitles = new Map(purchasingNavigation.items.map(({ href, label }) => [href.split("/").at(-1), label]));

export default function PurchasingPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Purchasing Dashboard" />}><PurchasingDashboard /></Suspense>;
}

function PurchasingDashboard() {
  const params = useSearchParams();
  const [counts, setCounts] = useState<QueueCounts>({});
  const [revision, setRevision] = useState(0);
  const refreshCounts = () => setRevision((value) => value + 1);
  const active = stages.find(({ id }) => id === params.get("section"))?.id ?? "requests";
  const initialSearch = params.get("search") ?? "";
  const receiptReference = params.get("receipt") ?? undefined;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled([listPurchasingRecords(signal), listPurchaseOrders(signal), listProductReturns(signal)])
      .then(([records, orders, returns]) => {
        if (signal.aborted) return;
        const next: QueueCounts = {};
        if (records.status === "fulfilled") {
          const items = records.value;
          const approvedRequests = items.filter((item) => item.kind === "requests" && item.status === "Approved");
          const rfqs = items.filter((item) => item.kind === "rfq");
          next.all = items.filter((item) => item.kind === "requests").length;
          next.requests = items.filter(isOpenPurchaseRequest).length;
          next.rfq = unlinkedPurchasingSources(approvedRequests, items, "rfq").length;
          next["supplier-quotations"] = unlinkedPurchasingSources(rfqs, items, "supplier-quotations").length +
            items.filter(isOpenSupplierQuotation).length;
        }
        if (orders.status === "fulfilled") {
          next["purchase-orders"] = orders.value.filter(isPurchaseOrderDraft).length;
          next.approvals = orders.value.filter(isPurchaseOrderAwaitingApproval).length;
          next["goods-receipts"] = orders.value.filter(isPurchaseOrderApproved).length;
        }
        if (returns.status === "fulfilled") next["purchase-returns"] = returns.value.filter((item) => item.kind === "supplier").length;
        setCounts(next);
      });
    return () => controller.abort();
  }, [active, revision]);

  return <PurchasingSection key={JSON.stringify([active, initialSearch, receiptReference])} active={active} initialSearch={initialSearch}
    receiptReference={receiptReference} counts={counts} onQueuesChanged={refreshCounts} />;
}

function PurchasingSection({ active, initialSearch, receiptReference, counts, onQueuesChanged }: {
  active: Stage; initialSearch: string; receiptReference?: string; counts: QueueCounts; onQueuesChanged: () => void;
}) {
  const router = useRouter();
  const orderId = useSearchParams().get("order");
  const [search, setSearch] = useState(initialSearch);
  const recordKind = active === "all" ? "requests" : purchasingRecordKinds.find((kind) => kind === active);
  const title = active === "all" ? "All Purchase Requests" : sectionTitles.get(active) ?? "Purchasing";
  const navigate = (section: string, query = "") => {
    const params = new URLSearchParams({ section });
    if (query) params.set("search", query);
    router.push(`/purchasing?${params}`, { scroll: false });
  };

  const renderToolbar = (filters?: ReactNode) => (
    <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
      <SearchFilters search={search} onSearch={setSearch} label={`Search ${title.toLowerCase()}`} placeholder={`Search ${title.toLowerCase()}…`}>
        {filters}
        {search && <button type="button" className="btn-secondary" onClick={() => setSearch("")}>Clear search</button>}
      </SearchFilters>
      <nav aria-label="Purchasing stages">
        <Tabs items={stages.map((stage) => ({ ...stage, count: counts[stage.id] }))}
          value={active} onChange={(id) => navigate(id)} layoutId="purchasing-stages" />
      </nav>
    </div>
  );

  return <div className="min-w-0 space-y-5">
    <PageHeader eyebrow="ERP" title="Purchasing Dashboard" />
    {recordKind ? <PurchasingRecords kind={recordKind} allRequests={active === "all"} title={title} search={search}
      onAdvance={navigate} toolbar={renderToolbar()} onQueuesChanged={onQueuesChanged} />
      : active === "purchase-orders" ? <PurchaseOrders embedded workflowSearch={search} renderToolbar={renderToolbar}
        onAdvance={(number) => navigate("approvals", number)} onQueuesChanged={onQueuesChanged} />
      : active === "goods-receipts" ? <GoodsReceipts key={orderId} initialOrderId={orderId} workflowSearch={search} toolbar={renderToolbar()} />
      : active === "purchase-returns" ? <ProductReturns supplierOnly embedded workflowSearch={search} receiptReference={receiptReference}
        toolbar={renderToolbar()} onQueuesChanged={onQueuesChanged} />
      : <PurchaseOrders approvalQueue embedded workflowSearch={search} renderToolbar={renderToolbar}
        onAdvance={(number) => navigate("goods-receipts", number)} onQueuesChanged={onQueuesChanged} />}
  </div>;
}
