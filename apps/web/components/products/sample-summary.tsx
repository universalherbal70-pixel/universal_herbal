import { ShipmentTimeline, SummaryCard } from "@/components/ui/shipment-timeline";
import { sampleProgressStatus, type SampleRequest } from "@herbal/types";
import { sampleDate } from "@/lib/sample-requests";

function shipmentStage(sample: SampleRequest) {
  const status = sampleProgressStatus(sample.trialStatus);
  if (["Delivered", "Testing in progress", "Trial complete"].includes(status)) return 4;
  if (status === "Dispatched" || sample.dispatchedOn) return 3;
  if (status === "Packed") return 2;
  return status === "Awaiting dispatch" ? 1 : 0;
}

export function SampleSummary({ sample }: { sample: SampleRequest }) {
  return <>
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
    <SummaryCard title="Shipment details">
      <ShipmentTimeline current={shipmentStage(sample)} firstLabel="Request received"
        received={sample.trialStatus === "Awaiting approval" ? "Awaiting approval" : "Sample request recorded"}
        confirmed="Request approved for packing" courier={sample.courierPartner}
        createdAt={sample.requestedOn} dispatchedOn={sample.dispatchedOn} formatDate={sampleDate} />
    </SummaryCard>
  </>;
}
