"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ClipboardCheck } from "lucide-react";
import { sampleTrialStatuses, type SampleRequest } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { approveSampleRequest, getSampleRequest, updateSampleProgress } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleDate, sampleErrorText, sampleNumber, sampleStatusStyles, sampleWorkflow } from "@/lib/sample-requests";
import { cn } from "@/lib/utils";

const nextActions = {
  Requested: "Send for approval",
  "Awaiting approval": "Approve request",
  "Awaiting dispatch": "Mark dispatched",
  Dispatched: "Start testing",
  "Testing in progress": "Complete trial",
} as const;

const queueLabels = { requests: "Request", approvals: "Approve", dispatch: "Dispatch", tracking: "Tracking", feedback: "Feedback", conversion: "Conversion" };

export function SampleRequestDetail({ id, backHref }: { id: string; backHref: string }) {
  const router = useRouter();
  const { user } = useCrm();
  const { toast } = useToast();
  const [request, setRequest] = useState<SampleRequest>();
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    getSampleRequest(id, controller.signal).then(
      (item) => { if (!controller.signal.aborted) setRequest(item); },
      (cause) => { if (!controller.signal.aborted) setLoadError(sampleErrorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt, id, user?.id]);

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError("");
    try {
      await action();
    } catch (cause) {
      setActionError(sampleErrorText(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function saveProgress(action: () => Promise<SampleRequest>) {
    return run(async () => {
      const saved = await action();
      setRequest(saved);
      toast({ title: "Sample progress updated", description: sampleNumber(saved.number) });
      router.push(`/samples?view=${sampleWorkflow(saved).view}`);
    });
  }

  const back = <Link href={backHref} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
    <ArrowLeft aria-hidden="true" className="size-4" /> Back to Samples
  </Link>;
  if (!request) {
    return loadError ? <EmptyState title="Could not load sample request" description={loadError}
      action={<div className="flex flex-wrap justify-center gap-2">{back}
        <button type="button" className="btn-secondary" onClick={() => { setLoadError(""); setAttempt((n) => n + 1); }}>Retry</button>
      </div>} /> : <div className="space-y-5">
        {back}
        <p role="status" className="card p-5 text-sm text-muted">Loading sample request...</p>
      </div>;
  }

  const currentStep = sampleTrialStatuses.indexOf(request.trialStatus);
  const nextStatus = sampleTrialStatuses[currentStep + 1];
  const nextLabel = nextStatus ? nextActions[request.trialStatus as keyof typeof nextActions] : undefined;
  const workflow = sampleWorkflow(request);
  const canAdvance = user?.role === "admin" || user?.role === "sales";
  const conversionActions = request.conversionStatus === "Pending" ? ["Converted", "Rejected"] as const : ["Pending"] as const;

  return <div className="space-y-5">
    {back}
    <PageHeader eyebrow="Samples / Request" title={sampleNumber(request.number)} description={request.customerName}
      actions={currentStep >= sampleTrialStatuses.indexOf("Dispatched") || request.dispatchedOn
        ? <Link href={`/logistics?section=sample-dispatch&search=${sampleNumber(request.number)}`} className="btn-secondary">
          View in Logistics
        </Link> : undefined} />
    {actionError && <p role="alert" className="card p-4 text-sm text-clay">{actionError}</p>}
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="card overflow-hidden" aria-labelledby="sample-progress-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-mint/40 p-5">
          <h2 id="sample-progress-heading" className="section-title flex items-center gap-2">
            <ClipboardCheck aria-hidden="true" className="size-5 text-forest" /> Sample progress
          </h2>
          <span className={cn("chip", sampleStatusStyles[workflow.label])}>{workflow.label}</span>
        </div>
        <div className="space-y-4 p-5">
          <ol className="space-y-3" aria-label="Trial progress">
            {sampleTrialStatuses.map((step, index) => <li key={step} aria-current={index === currentStep ? "step" : undefined}
              className="flex items-center gap-3 text-sm">
              <span aria-hidden="true" className={cn("grid size-7 place-items-center rounded-full border border-line", index < currentStep && "bg-forest text-white", index === currentStep && "border-forest bg-mint text-forest")}>
                {index < currentStep ? <Check className="size-4" /> : index + 1}
              </span>
              <span className={index === currentStep ? "font-semibold text-forest" : "text-muted"}>{step}</span>
            </li>)}
          </ol>
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {canAdvance && nextLabel && nextStatus && <button type="button" className="btn-primary" disabled={busy}
              onClick={() => void saveProgress(() => nextStatus === "Awaiting dispatch"
                ? approveSampleRequest(id) : updateSampleProgress(id, { trialStatus: nextStatus }))}>
              {busy ? "Updating..." : nextLabel} <ArrowRight aria-hidden="true" className="size-3.5" />
            </button>}
            <Link href={`/samples?view=${workflow.view}`} className="btn-secondary">Open {queueLabels[workflow.view]}</Link>
          </div>
        </div>
      </section>
      <div className="min-w-0 space-y-4">
        <section className="card space-y-3 p-5" aria-labelledby="sample-details-heading">
          <h2 id="sample-details-heading" className="section-title">Request details</h2>
          <dl className="grid grid-cols-2 gap-3 break-words text-sm">
            {[
              ["Customer", request.customerName], ["Contact", request.contactPerson],
              ["Product", `${request.productName} (${request.productSku})`], ["Quantity", request.quantity],
              ["Application", request.application], ["Assigned to", request.assigneeName],
              ["Requested on", sampleDate(request.requestedOn)], ["Batch", request.batchNumber],
              ["Dispatched on", sampleDate(request.dispatchedOn)], ["Courier tracking", request.trackingNumber],
              ["Follow-up", sampleDate(request.followUpOn)],
            ].map(([label, value]) => <div key={label}>
              <dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{value || "—"}</dd>
            </div>)}
          </dl>
          {request.feedback && <div className="border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-muted">Customer feedback</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{request.feedback}</p>
          </div>}
        </section>
        {canAdvance && request.trialStatus === "Trial complete" && <section className="card space-y-3 p-5" aria-labelledby="sample-conversion-heading">
          <h2 id="sample-conversion-heading" className="section-title">Conversion</h2>
          <div className="flex flex-wrap gap-2">
            {conversionActions.map((conversionStatus) => <button key={conversionStatus} type="button"
              className={conversionStatus === "Converted" ? "btn-primary" : "btn-secondary"} disabled={busy}
              onClick={() => void saveProgress(() => updateSampleProgress(id, { conversionStatus }))}>
              {conversionStatus === "Pending" ? "Reopen conversion" : `Mark ${conversionStatus.toLowerCase()}`}
            </button>)}
          </div>
        </section>}
      </div>
    </div>
  </div>;
}
