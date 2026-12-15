"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardCheck, PackageCheck, Truck } from "lucide-react";
import { logisticsSections } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import type { ProductReturn, SampleRequest, JobWorkDispatch, PurchaseOrder } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { purchaseLink, warehouseLink } from "@/lib/purchase-links";
import { PurchaseProgress, shipmentAction } from "@/components/inventory/purchase-progress";
import { listJobWorkDispatches, createJobWorkDispatch, receiveJobWorkDispatch, listPurchaseOrders, listProductReturns, listSampleRequests } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleNumber } from "@/lib/sample-requests";

type LogisticsSection = keyof typeof logisticsSections;
type DispatchSource = "purchase-inbound" | "sales-dispatch" | "sample-dispatch" | "purchase-return-dispatch" | "job-work-dispatch";
type Dispatch = {
  id: string;
  source: DispatchSource;
  number: string;
  href: string;
  party: string;
  detail: string;
  courier?: string;
  tracking?: string | null;
  dispatchedOn?: string | null;
  expectedOn?: string;
  status: "Awaiting dispatch" | "Dispatched" | "Delivered";
  order?: PurchaseOrder;
};

const defaultSection = "sales-dispatch";
const sections = Object.entries(logisticsSections) as [LogisticsSection, string][];
const dateText = (value?: string | null) => value
  ? formatDate(value.includes("T") ? value : value + "T00:00:00")
  : "—";
const returnNumber = (number: number) => "RET-" + String(number).padStart(3, "0");

export function LogisticsWorkspace() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("section");
  const section = requested && Object.hasOwn(logisticsSections, requested) ? requested as LogisticsSection : defaultSection;
  return <LogisticsDashboard key={section + ":" + (params.get("search") ?? "")} section={section}
    initialSearch={params.get("search") ?? ""}
    onSectionChange={(id) => {
      if (id === section) return;
      router.push(id === defaultSection ? "/logistics" : "/logistics?section=" + id, { scroll: false });
    }} />;
}

function LogisticsDashboard({ section, initialSearch, onSectionChange }: {
  section: LogisticsSection;
  initialSearch: string;
  onSectionChange: (id: string) => void;
}) {
  const { state, hydrated, user } = useCrm();
  const [orders, setOrders] = useState<PurchaseOrder[]>();
  const [jobs, setJobs] = useState<JobWorkDispatch[]>();
  const [jobError, setJobError] = useState(false);
  const [purchaseError, setPurchaseError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const admin = user?.role === "admin";
  const inbound = section === "purchase-inbound";
  const jobWork = section === "job-work-dispatch";
  async function saveJob(task: () => Promise<JobWorkDispatch>) {
    setSaving(true);
    setSaveError("");
    try {
      const job = await task();
      setJobs(items => [job, ...(items ?? []).filter(item => item.id !== job.id)]);
      return true;
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not save dispatch.");
      return false;
    } finally { setSaving(false); }
  }
  const [samples, setSamples] = useState<SampleRequest[]>();
  const [returns, setReturns] = useState<ProductReturn[]>();
  const [sampleError, setSampleError] = useState(false);
  const [returnError, setReturnError] = useState(false);
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState("all");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void listPurchaseOrders(signal).then(
      items => { if (!signal.aborted) setOrders(items.filter(item => item.approvedAt)); },
      () => { if (!signal.aborted) setPurchaseError(true); },
    );
    void listJobWorkDispatches(signal).then(
      items => { if (!signal.aborted) setJobs(items); },
      () => { if (!signal.aborted) setJobError(true); },
    );
    void listSampleRequests(signal).then(
      (items) => { if (!signal.aborted) setSamples(items); },
      () => { if (!signal.aborted) setSampleError(true); },
    );
    void listProductReturns(signal).then(
      (items) => { if (!signal.aborted) setReturns(items); },
      () => { if (!signal.aborted) setReturnError(true); },
    );
    return () => controller.abort();
  }, [attempt]);

  const sales: Dispatch[] = state.orders
    .filter((order) => order.status === "shipped" || order.status === "delivered")
    .map((order) => ({
      id: order.id, source: "sales-dispatch", number: order.number, href: "/orders/" + encodeURIComponent(order.id),
      party: order.customerName, detail: order.city, courier: order.courierPartner, expectedOn: order.expectedAt,
      status: order.status === "delivered" ? "Delivered" : "Dispatched",
    }));
  const sampleDispatches: Dispatch[] = (samples ?? [])
    .filter((sample) => sample.dispatchedOn || ["Dispatched", "Testing in progress", "Trial complete"].includes(sample.trialStatus))
    .map((sample) => ({
      id: sample.id, source: "sample-dispatch", number: sampleNumber(sample.number), href: "/samples/" + encodeURIComponent(sample.id),
      party: sample.customerName, detail: sample.productName + " · " + sample.quantity,
      tracking: sample.trackingNumber, dispatchedOn: sample.dispatchedOn, status: "Dispatched",
    }));
  const supplierDispatches: Dispatch[] = (returns ?? [])
    .filter((record) => record.kind === "supplier" && ["Sent to Vendor", "Received by Vendor"].includes(record.stockStatus))
    .map((record) => ({
      id: record.id, source: "purchase-return-dispatch", number: returnNumber(record.number),
      href: "/purchasing?section=purchase-returns&search=" + returnNumber(record.number),
      party: record.party, detail: record.linkedDocumentLabel ?? record.originalDocument,
      status: record.stockStatus === "Received by Vendor" ? "Delivered" : "Dispatched",
    }));
  const purchases: Dispatch[] = (orders ?? []).map(order => {
    const s = order.shipment;
    const complete = order.items.every(line => line.receivedQuantity === line.quantity);
    return {
      id: order.id, order, source: "purchase-inbound", number: order.number, party: order.supplier,
      href: purchaseLink(order), detail: [s?.grn, ...order.items.map(item => item.name)].filter(Boolean).join(" / "),
      courier: s?.carrier ?? undefined, tracking: [s?.lr, s?.vehicle, s?.tracking].filter(Boolean).join(" / "),
      dispatchedOn: s?.dispatchedAt, expectedOn: order.expectedOn ?? undefined,
      status: complete ? "Delivered" : s?.dispatchedAt ? "Dispatched" : "Awaiting dispatch",
    };
  });
  const work: Dispatch[] = (jobs ?? []).map(job => ({
    id: job.id, source: "job-work-dispatch", number: "JW-" + String(job.number).padStart(4, "0"),
    href: "/logistics?section=job-work-dispatch&search=JW-" + String(job.number).padStart(4, "0"),
    party: job.processor, detail: job.material + " / " + job.quantity, courier: job.courier ?? undefined,
    tracking: job.tracking, dispatchedOn: job.dispatchedOn, status: job.receivedAt ? "Delivered" : "Dispatched",
  }));
  const tracking = [...sales, ...sampleDispatches, ...supplierDispatches, ...work, ...purchases.filter(item => item.status !== "Awaiting dispatch")];
  const delivered = [...tracking.filter(item => item.status === "Delivered"), ...purchases.filter(item => item.status !== "Delivered" && item.order?.receiptCount)];
  const sources: Record<LogisticsSection, Dispatch[]> = {
    "purchase-inbound": purchases,
    "sales-dispatch": sales,
    "sample-dispatch": sampleDispatches,
    "purchase-return-dispatch": supplierDispatches,
    "job-work-dispatch": work,
    tracking,
    pod: delivered,
  };
  const loaded: Record<LogisticsSection, boolean> = {
    "purchase-inbound": !!orders,
    "sales-dispatch": hydrated,
    "sample-dispatch": !!samples,
    "purchase-return-dispatch": !!returns,
    "job-work-dispatch": !!jobs,
    tracking: hydrated && !!samples && !!returns && !!jobs && !!orders,
    pod: hydrated && !!returns && !!jobs && !!orders,
  };
  const errors = [
    ...(jobError && (jobWork || section === "tracking" || section === "pod") ? ["job work"] : []),
    ...(purchaseError && (inbound || section === "tracking" || section === "pod") ? ["incoming purchases"] : []),
    ...(sampleError && (section === "sample-dispatch" || section === "tracking") ? ["sample dispatches"] : []),
    ...(returnError && (section === "purchase-return-dispatch" || section === "tracking" || section === "pod") ? ["purchase return dispatches"] : []),
  ];
  const loading = !loaded[section] && !errors.length;
  const title = logisticsSections[section];
  const records = sources[section];
  const term = search.trim().toLowerCase();
  const visible = records.filter((record) => (status === "all" || record.status === status) &&
    [record.number, record.party, record.detail, record.courier, record.tracking, logisticsSections[record.source], record.status]
      .some((value) => value?.toLowerCase().includes(term)));
  const pagination = usePagination(visible, JSON.stringify([term, status]));
  const proof = section === "pod";
  const combined = proof || section === "tracking";
  const showDispatchDate = inbound || jobWork || section === "sample-dispatch" || section === "tracking";
  const showExpectedDate = inbound || section === "sales-dispatch" || combined;

  return <div className="min-w-0 space-y-5">
    <PageHeader eyebrow="ERP" title="Logistics" description={inbound ? "Approved POs appear here. Assign the courier, record dispatch and track the shipment. On arrival, use Go to GRN to receive goods."
      : proof ? "Open GRN photos for incoming goods. Google Form submissions are available in Transporter Receipts."
      : "Track customer deliveries, incoming purchases, samples, job work and supplier returns."}
      actions={<Link className="btn-secondary" href="/transporter-receipts">Transporter Receipts</Link>} />
    <SummaryCards className="sm:grid-cols-2 xl:grid-cols-4" stats={[
      { label: "Incoming purchases", value: orders ? String(purchases.length) : "-", icon: <PackageCheck className="size-4" />, accent: "#23755a" },
      { label: "Sales dispatches", value: hydrated ? String(sales.length) : "—", icon: <Truck className="size-4" />, accent: "#155ca8" },
      { label: "Sample dispatches", value: samples ? String(sampleDispatches.length) : "—", icon: <PackageCheck className="size-4" />, accent: "#4e7a8a" },
      { label: "Purchase return dispatches", value: returns ? String(supplierDispatches.length) : "—", icon: <ClipboardCheck className="size-4" />, accent: "#a56428" },
    ]} />
    <section className="card overflow-hidden" aria-label={title}>
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label={"Search " + title.toLowerCase()}
          placeholder="Search reference, recipient, or tracking number">
          {!proof && section !== "job-work-dispatch" && section !== "sample-dispatch" &&
            <select aria-label="Delivery status" className="select w-auto py-2 text-[11.5px]"
              value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All delivery statuses</option>
              {inbound && <option>Awaiting dispatch</option>}
              <option>Dispatched</option>
              <option>Delivered</option>
            </select>}
        </SearchFilters>
        <nav aria-label="Logistics sections">
          <Tabs items={sections.map(([id, label]) => ({ id, label, count: loaded[id] ? sources[id].length : undefined }))}
            value={section} layoutId="logistics-section-tabs" onChange={onSectionChange} />
        </nav>
      </div>
      {jobWork && admin && <details className="border-b border-line p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-forest">New job work dispatch</summary>
        <form className="mt-3" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          const read = (name: string) => String(values.get(name) ?? "").trim();
          const saved = await saveJob(() => createJobWorkDispatch({
            id: crypto.randomUUID(), processor: read("processor"), material: read("material"), quantity: read("quantity"),
            dispatchedOn: read("dispatchedOn"), courier: read("courier"), tracking: read("tracking"),
          }));
          if (saved) { form.reset(); setSearch(""); }
        }}>
          <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" disabled={saving || !jobs}>
            <label>Processor<input className="input mt-1" name="processor" maxLength={160} required /></label>
            <label>Material<input className="input mt-1" name="material" maxLength={200} required /></label>
            <label>Quantity with unit<input className="input mt-1" name="quantity" maxLength={80} required /></label>
            <label>Dispatched on<input className="input mt-1" type="date" name="dispatchedOn" required /></label>
            <label>Courier<input className="input mt-1" name="courier" maxLength={160} /></label>
            <label>Tracking number<input className="input mt-1" name="tracking" maxLength={160} /></label>
            <button className="btn-primary">Save dispatch</button>
          </fieldset>
        </form>
      </details>}
      {saveError && <p role="alert" className="p-4 text-sm text-clay">{saveError}</p>}
      {errors.length > 0 && <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <p role="alert" className="text-sm text-clay">Could not load {errors.join(" or ")}.</p>
        <button type="button" className="btn-secondary" onClick={() => {
          setJobError(false);
          setPurchaseError(false);
          setSampleError(false);
          setReturnError(false);
          retry((value) => value + 1);
        }}>Retry</button>
      </div>}
      {loading ? <p role="status" className="p-4 text-sm text-muted">Loading logistics records…</p>
        : !visible.length ? <div className="p-4"><EmptyState
          title={term || status !== "all" ? "No matching dispatch records" : "No " + title.toLowerCase() + " records yet"}
          description={inbound ? "Approve a purchase order in Purchasing to start tracking it here." : undefined} /></div>
        : <div role="region" aria-label={title + " table"} tabIndex={0} className="overflow-x-auto focus-visible:outline-emerald">
          <table className="data-table min-w-[48rem]">
            <thead><tr>
              <th scope="col">Reference</th>
              {combined && <th scope="col">Type</th>}
              <th scope="col">{inbound ? "Supplier" : combined ? "Party" : jobWork ? "Processor" : "Recipient"}</th>
              <th scope="col">Details</th>
              {showDispatchDate && <th scope="col">Dispatched on</th>}
              {showExpectedDate && <th scope="col">Expected delivery</th>}
              {!proof && <><th scope="col">Courier or tracking</th><th scope="col">Status</th></>}
              {proof && <th scope="col">Proof status</th>}
              {(inbound || jobWork) && <th scope="col">Next step</th>}
            </tr></thead>
            <tbody>{pagination.items.map((record) => <tr key={record.source + ":" + record.id}>
              <td><Link href={record.href} className="whitespace-nowrap font-semibold text-forest hover:underline">{record.number}</Link></td>
              {combined && <td>{logisticsSections[record.source]}</td>}
              <td>{record.party}</td>
              <td>{record.detail || "—"}</td>
              {showDispatchDate && <td>{dateText(record.dispatchedOn)}</td>}
              {showExpectedDate && <td>{dateText(record.expectedOn)}</td>}
              {!proof && <>
                <td>{record.courier || record.tracking || "—"}
                  {record.courier && record.tracking && <p className="text-xs text-muted">{record.tracking}</p>}</td>
                <td>{record.order ? <PurchaseProgress order={record.order} /> : <span className={record.status === "Delivered" ? "chip bg-mint text-forest" : "chip bg-blue-50 text-blue-800"}>
                  <span className="size-1.5 rounded-full bg-current opacity-70" />{record.status}
                </span>}</td>
              </>}
              {proof && <td>{record.order?.receiptCount ? <Link className="btn-secondary" href={record.href}>View GRN photos ({record.order.receiptCount})</Link> : <span className="chip bg-amber-50 text-amber-800">No linked proof</span>}</td>}
              {inbound && record.order && <td>
                <Link className="btn-secondary whitespace-nowrap" href={record.status === "Delivered" ? warehouseLink(record.order.number) : record.href}>
                  {record.status === "Delivered" ? "Warehouse stock" : admin ? shipmentAction(record.order) : "View shipment"}
                </Link>
              </td>}
              {jobWork && <td>{record.status === "Delivered" ? "Received" : admin && <button className="btn-secondary" disabled={saving} onClick={() => void saveJob(() => receiveJobWorkDispatch(record.id))}>Mark received</button>}</td>}
            </tr>)}</tbody>
          </table>
        </div>}
      {!loading && <Pagination label={title + " pages"} {...pagination}
        summary={pagination.total > 0
          ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching records</>
          : "0 matching records"} />}
    </section>
  </div>;
}
