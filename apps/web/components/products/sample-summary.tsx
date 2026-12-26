import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { SampleRequest } from "@herbal/types";
import { sampleDate, sampleNumber, sampleWorkflow } from "@/lib/sample-requests";

function SummaryCard({ title, children }: { title: string; children: ReactNode }) {
  return <details open className="card group min-w-0 p-5 text-ink">
    <summary className="section-title flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-90" />
      {title}
    </summary>
    <div className="mt-6 text-sm [overflow-wrap:anywhere]">{children}</div>
  </details>;
}

export function SampleSummary({ sample }: { sample: SampleRequest }) {
  const tracking = sample.trackingNumber?.trim();
  const url = tracking && URL.canParse(tracking) && /^https?:\/\//i.test(tracking) ? tracking : undefined;
  const shipment: [string, ReactNode][] = [
    ["Shipment status URL", url && <a className="text-forest underline" href={url} target="_blank" rel="noopener noreferrer">{url}</a>],
    ["Shipment tracking number", url ? undefined : tracking],
    ["Courier", sample.courierPartner],
    ["Shipped on", sample.dispatchedOn && sampleDate(sample.dispatchedOn)],
  ];

  return <>
    <SummaryCard title="Sample details">
      <dl className="space-y-3">
        {[
          ["Request", sampleNumber(sample.number)], ["Requested on", sampleDate(sample.requestedOn)],
          ["Status", sampleWorkflow(sample).label], ["Assigned to", sample.assigneeName],
          ["Contact", sample.contactPerson], ["Product", sample.productName], ["Quantity", sample.quantity],
          ["Application", sample.application], ["Batch number", sample.batchNumber],
        ].map(([label, value]) => <div key={label} className="flex justify-between gap-3">
          <dt className="text-muted">{label}</dt><dd className="text-right font-semibold">{value || "--"}</dd>
        </div>)}
      </dl>
    </SummaryCard>
    <SummaryCard title="Feedback and follow-up">
      <dl className="space-y-3">
        {[
          ["Customer feedback", sample.feedback], ["Follow-up date", sample.followUpOn && sampleDate(sample.followUpOn)],
          ["Follow-up notes", sample.followUpNotes], ["Conversion status", sample.conversionStatus],
        ].map(([label, value]) => <div key={label}>
          <dt className="text-muted">{label}</dt><dd className="mt-1 whitespace-pre-wrap">{value || "--"}</dd>
        </div>)}
      </dl>
    </SummaryCard>
    <SummaryCard title="Sample shipment">
      <dl className="divide-y divide-dotted divide-line">
        {shipment.map(([label, value]) => <div key={label} className="py-3 first:pt-0 last:pb-0">
          <dt>{label}</dt>
          <dd className="mt-1 font-medium">{value || "--"}</dd>
        </div>)}
      </dl>
    </SummaryCard>
  </>;
}
