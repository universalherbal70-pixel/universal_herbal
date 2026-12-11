import type { Notification } from "@herbal/types";

export function notificationDestination(item: Notification) {
  const leadId = item.data?.leadId;
  if (item.type === "lead-stock-request" && typeof leadId === "string" && leadId) {
    return `/leads/${encodeURIComponent(leadId)}`;
  }
  return item.href;
}
