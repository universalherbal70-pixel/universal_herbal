import type { SupportCase } from "@herbal/types";
import { cn } from "@/lib/utils";

export const statusLabels = { open: "Open", pending: "Pending", resolved: "Resolved" };
export const priorityLabels = { high: "High", medium: "Medium", low: "Low" };

const styles = {
  high: "bg-red-50 text-red-700",
  medium: "bg-amber-50 text-amber-800",
  low: "bg-slate-100 text-slate-700",
  open: "bg-amber-50 text-amber-800",
  pending: "bg-sky-50 text-sky-800",
  resolved: "bg-emerald-50 text-emerald-800",
};

export const caseNumber = (number: number) => `T-${String(number).padStart(4, "0")}`;
export const errorText = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

export function SupportChip({ value }: { value: SupportCase["priority"] | SupportCase["status"] }) {
  const labels = { ...statusLabels, ...priorityLabels };
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", styles[value])}>{labels[value]}</span>;
}

export function responseSla(record: SupportCase, now: number) {
  const due = Date.parse(record.responseDueAt);
  if (record.firstResponseAt) {
    const onTime = Date.parse(record.firstResponseAt) <= due;
    return { label: onTime ? "Met" : "Responded late", tone: onTime ? "text-forest" : "text-clay" };
  }
  if (record.status === "resolved") return { label: "Closed", tone: "text-muted" };
  const remaining = due - now;
  if (remaining <= 0) return { label: "Overdue", tone: "text-clay" };
  const minutes = Math.ceil(remaining / 60000);
  const duration = minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.ceil(minutes / 60)}h` : `${Math.ceil(minutes / 1440)}d`;
  return { label: `${duration} left`, tone: remaining <= 3600000 ? "text-amber-800" : "text-forest" };
}
