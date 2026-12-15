import { formatDate } from "@herbal/shared";
import type { SampleRequest } from "@herbal/types";

export const sampleNumber = (number: number) => `SMP-${String(number).padStart(4, "0")}`;
export const sampleDate = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : "—";
export const sampleErrorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";

export function sampleWorkflow(request: Pick<SampleRequest, "trialStatus" | "conversionStatus" | "dispatchedOn">) {
  if (request.trialStatus === "Trial complete") {
    return { view: "conversion", label: request.conversionStatus === "Pending" ? "Awaiting conversion" : request.conversionStatus } as const;
  }
  if (request.trialStatus === "Testing in progress") return { view: "feedback", label: "Testing in progress" } as const;
  if (request.trialStatus === "Dispatched" || request.dispatchedOn) return { view: "tracking", label: "Dispatched" } as const;
  if (request.trialStatus === "Awaiting dispatch") return { view: "dispatch", label: "Ready to dispatch" } as const;
  if (request.trialStatus === "Awaiting approval") return { view: "approvals", label: "Awaiting approval" } as const;
  return { view: "requests", label: "Requested" } as const;
}

export const sampleStatusStyles = {
  Requested: "bg-slate-100 text-slate-700 ring-slate-500/20",
  "Awaiting approval": "bg-amber-50 text-amber-800 ring-amber-600/20",
  "Ready to dispatch": "bg-cyan-50 text-cyan-800 ring-cyan-600/20",
  Dispatched: "bg-blue-50 text-blue-800 ring-blue-600/20",
  "Testing in progress": "bg-violet-50 text-violet-800 ring-violet-600/20",
  "Awaiting conversion": "bg-orange-50 text-orange-800 ring-orange-600/20",
  Converted: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  Rejected: "bg-rose-50 text-rose-800 ring-rose-600/20",
} satisfies Record<ReturnType<typeof sampleWorkflow>["label"], string>;
