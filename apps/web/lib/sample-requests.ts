import { formatDate } from "@herbal/shared";
import type { SampleRequest } from "@herbal/types";

export const sampleNumber = (number: number) => `SMP-${String(number).padStart(4, "0")}`;
export const sampleDate = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : "—";
export const sampleErrorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";

export const sampleStages = [
  { id: "requests", label: "Request", title: "Request details" },
  { id: "approvals", label: "Approve", title: "Sample approvals" },
  { id: "dispatch", label: "Dispatch", title: "Dispatch queue" },
  { id: "feedback", label: "Testing", title: "Testing" },
  { id: "result", label: "Result", title: "Result" },
] as const;

export function sampleWorkflow(request: Pick<SampleRequest, "trialStatus" | "dispatchedOn">) {
  if (request.trialStatus === "Trial complete") {
    return { view: "result", label: "Result" } as const;
  }
  if (request.trialStatus === "Testing in progress") return { view: "feedback", label: "Testing in progress" } as const;
  if (request.trialStatus === "Dispatched" || request.dispatchedOn) return { view: "dispatch", label: "Dispatched" } as const;
  if (request.trialStatus === "Awaiting dispatch") return { view: "approvals", label: "Approved" } as const;
  return { view: "requests", label: "Requested" } as const;
}

export const sampleStatusStyles = {
  Requested: "bg-yellow-100 text-yellow-800 ring-yellow-500/20",
  Approved: "bg-[#d8f5e4] text-[#007638] ring-transparent",
  Dispatched: "bg-blue-50 text-blue-800 ring-blue-600/20",
  "Testing in progress": "bg-violet-50 text-violet-800 ring-violet-600/20",
  Result: "bg-orange-100 text-orange-800 ring-orange-500/20",
} satisfies Record<ReturnType<typeof sampleWorkflow>["label"], string>;
