"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, FlaskConical, Pencil } from "lucide-react";
import { sampleTrialStatuses, type SampleRequest } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { OrderWorkspace } from "@/components/orders/order-workspace";
import { SampleRequestForm } from "./sample-request-form";
import { useToast } from "@/components/ui/toast";
import { approveSampleRequest, getSampleRequest, listSampleAssignees, updateSampleProgress } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleDate, sampleErrorText, sampleNumber, sampleStatusStyles, sampleWorkflow } from "@/lib/sample-requests";
import { cn } from "@/lib/utils";

const nextActions = {
  Requested: "Approve request",
  "Awaiting approval": "Approve request",
  "Awaiting dispatch": "Mark dispatched",
  Dispatched: "Start testing",
  "Testing in progress": "Complete trial",
} as const;

export function SampleRequestDetail({ id, backHref }: { id: string; backHref: string }) {
  const router = useRouter();
  const { user, state, hydrated, error: catalogueError } = useCrm();
  const [assignees, setAssignees] = useState<Awaited<ReturnType<typeof listSampleAssignees>>>();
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
  const nextStatus = request.trialStatus === "Requested" ? "Awaiting dispatch" : sampleTrialStatuses[currentStep + 1];
  const nextLabel = nextStatus ? nextActions[request.trialStatus as keyof typeof nextActions] : undefined;
  const workflow = sampleWorkflow(request);
  const canAdvance = user?.role === "admin";

  const card = "card [overflow-wrap:anywhere]";
  const fields = (items: [string, string | null][]) => <dl className="grid gap-4 text-sm">
    {items.map(([label, value]) => <div key={label}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap font-medium">{value || "—"}</dd>
    </div>)}
  </dl>;
  const summary = "cursor-pointer p-4 font-semibold";
  return <>
    <OrderWorkspace sample={request} header={<>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
          {back}
          {canAdvance && <button type="button" disabled={!hydrated || busy} className="btn-ghost text-sm"
            onClick={() => void run(async () => setAssignees(await listSampleAssignees()))}>
            <Pencil className="size-4" /> Edit
          </button>}
        </div>
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            <FlaskConical className="size-8 shrink-0 rounded-full bg-paper-deep p-2 text-ink" />
            <div className="min-w-0">
              <p className="text-xs text-muted">{sampleNumber(request.number)}</p>
              <h1 className="text-lg font-semibold">{request.customerName}</h1>
            </div>
          </div>
          <p className="text-sm">{request.productName} · {request.quantity}</p>
          <p className="text-sm text-muted">Requested {sampleDate(request.requestedOn)}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">Status
            <span className={cn("chip", sampleStatusStyles[workflow.label])}>{workflow.label}</span>
          </div>
          {canAdvance && nextLabel && nextStatus && <button type="button" className="btn-primary w-full" disabled={busy}
            onClick={() => void saveProgress(() => nextStatus === "Awaiting dispatch"
              ? approveSampleRequest(id) : updateSampleProgress(id, { trialStatus: nextStatus }))}>
            {busy ? "Updating..." : nextLabel} <ArrowRight aria-hidden="true" className="size-4" />
          </button>}
          {actionError && <p role="alert" className="text-sm text-clay">{actionError}</p>}
        </div>
    </>} overview={<>
        <section className={cn(card, "p-5")}>
          <h2 className="mb-4 font-semibold">Request details</h2>
          {fields([["Product", request.productName], ["Quantity", request.quantity], ["Application", request.application],
            ["Customer feedback", request.feedback]])}
        </section>
        <section className={cn(card, "p-5")}>
          <h2 className="mb-4 font-semibold">Shipment</h2>
          {fields([["Batch", request.batchNumber], ["Dispatched on", sampleDate(request.dispatchedOn)], ["Courier tracking", request.trackingNumber]])}
          {(currentStep >= sampleTrialStatuses.indexOf("Dispatched") || request.dispatchedOn) &&
            <Link href={"/logistics?section=sample-dispatch&search=" + sampleNumber(request.number)} className="btn-secondary mt-4">View in Logistics</Link>}
        </section>
    </>}>
      <details open className={card}>
        <summary className={summary}>About this sample</summary>
        <div className="px-4 pb-5">
          {fields([["Assigned to", request.assigneeName], ["Contact", request.contactPerson],
            ["Product SKU", request.productSku], ["Application", request.application],
            ["Follow-up", sampleDate(request.followUpOn)]])}
        </div>
      </details>
    </OrderWorkspace>
    {assignees && <SampleRequestForm item={request} customers={state.customers} products={state.products} assignees={assignees}
      defaultAssignee={request.assigneeId} catalogueError={catalogueError} onClose={() => setAssignees(undefined)}
      onSaved={saved => { setRequest(saved); setAssignees(undefined); toast({ title: "Sample order updated" }); }} />}
  </>;
}
