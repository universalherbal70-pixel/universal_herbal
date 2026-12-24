import type {
  CustomerStatus,
  LeadStage,
  OrderStatus,
  PaymentStatus,
  StockHealth,
} from "@herbal/types";
import {
  customerStatusStyles,
  orderStatusLabels,
  orderStatusStyles,
  paymentStatusStyles,
  stockHealthStyles,
} from "@herbal/shared";
import { leadStatusLabel } from "@/lib/lead-status";
import { cn } from "@/lib/utils";

type BadgeKind = "customer" | "order" | "payment" | "stock" | "lead";

interface StatusBadgeProps {
  kind: BadgeKind;
  value: CustomerStatus | OrderStatus | PaymentStatus | StockHealth | LeadStage;
  dot?: boolean;
  className?: string;
}

const styles: Record<Exclude<BadgeKind, "lead">, Record<string, string>> = {
  customer: customerStatusStyles,
  order: orderStatusStyles,
  payment: paymentStatusStyles,
  stock: stockHealthStyles,
};

const leadColors: Record<LeadStage, string> = {
  new: "#7C8B84",
  contacted: "#3E7CB1",
  qualified: "#8A6BBE",
  proposal: "#C58A2C",
  negotiation: "#D97757",
  won: "#2F7A54",
  lost: "#B06A7A",
};

export function StatusBadge({ kind, value, dot = true, className }: StatusBadgeProps) {
  if (kind === "lead") {
    const stage = value as LeadStage;
    return (
      <span
        className={cn("chip bg-surface text-ink-soft ring-line", className)}
        style={{ color: leadColors[stage] }}
      >
        <span className="size-1.5 rounded-full" style={{ backgroundColor: leadColors[stage] }} />
        {leadStatusLabel(stage)}
      </span>
    );
  }

  const label = String(value);
  return (
    <span className={cn("chip capitalize", styles[kind][label], className)}>
      {dot ? <span className="size-1.5 rounded-full bg-current opacity-70" /> : null}
      {kind === "order" ? orderStatusLabels[value as OrderStatus] : label.replace("-", " ")}
    </span>
  );
}
