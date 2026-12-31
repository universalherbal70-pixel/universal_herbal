import { formatDate, orderStatusStyles } from "@herbal/shared";
import { sampleProgressStatus, type SampleRequest } from "@herbal/types";

export const sampleNumber = (number: number) => `SMP-${String(number).padStart(4, "0")}`;
export const sampleDate = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : "—";
export const sampleErrorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";

export type ProductCustomer = { customerId: string; contactPerson: string };

// Most recent customer/contact for each sampled product, used to auto-fill the
// customer as soon as a product is chosen on a new sample request.
export function latestCustomerByProduct(requests: SampleRequest[]): Record<string, ProductCustomer> {
  const result: Record<string, ProductCustomer> = {};
  for (const row of [...requests].sort((a, b) => a.requestedOn.localeCompare(b.requestedOn) || a.number - b.number)) {
    if (!row.customerId) continue;
    result[row.productId] = { customerId: row.customerId, contactPerson: row.contactPerson };
  }
  return result;
}

export const sampleStages = [
  { id: "all", label: "All", title: "All sample requests" },
  { id: "requests", label: "Request", title: "Request details" },
  { id: "approvals", label: "Approve", title: "Sample approvals" },
  { id: "packed", label: "Packed", title: "Packed samples" },
  { id: "shipped", label: "Shipped", title: "Shipped samples" },
  { id: "delivered", label: "Delivered", title: "Delivered samples" },
] as const;

export function sampleWorkflow(request: Pick<SampleRequest, "trialStatus" | "dispatchedOn">) {
  if (request.trialStatus === "Delivered") return { view: "delivered", label: "Delivered" } as const;
  if (request.trialStatus === "Dispatched") return { view: "shipped", label: "Shipped" } as const;
  if (request.trialStatus === "Testing in progress" || request.trialStatus === "Trial complete") {
    return { view: "delivered", label: request.trialStatus } as const;
  }
  if (request.dispatchedOn) return { view: "shipped", label: "Dispatched" } as const;
  if (request.trialStatus === "Awaiting approval") return { view: "approvals", label: "Awaiting approval" } as const;
  if (request.trialStatus === "Packed") return { view: "packed", label: "Packed" } as const;
  if (sampleProgressStatus(request.trialStatus) === "Awaiting dispatch") return { view: "approvals", label: "Approved" } as const;
  return { view: "requests", label: "Requested" } as const;
}

export const sampleStatusStyles = {
  Requested: "bg-yellow-100 text-yellow-800 ring-yellow-500/20",
  "Awaiting approval": "bg-amber-50 text-amber-800 ring-amber-600/20",
  Approved: "bg-[#d8f5e4] text-[#007638] ring-transparent",
  Packed: "bg-purple-100 text-purple-800 ring-purple-600/20",
  Shipped: orderStatusStyles.shipped,
  Delivered: orderStatusStyles.delivered,
  "Testing in progress": "bg-purple-100 text-purple-800 ring-purple-500/20",
  "Trial complete": orderStatusStyles.delivered,
  Dispatched: orderStatusStyles.shipped,
} satisfies Record<ReturnType<typeof sampleWorkflow>["label"], string>;
