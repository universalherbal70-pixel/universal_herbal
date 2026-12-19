import type { Lead } from "@herbal/types";
import { leadStages } from "@herbal/config";

type DealStageConfig = {
  id: (typeof leadStages)[number]["id"] | "lost";
  label: string;
  accent: string;
  probability?: number;
};

export const dealStages: readonly DealStageConfig[] = [
  ...leadStages,
  { id: "lost", label: "Lost", accent: "#a65c6d" },
] as const;

export type DealStage = (typeof dealStages)[number]["id"];

export const dealTypeLabels = {
  "new-business": "New business",
  "existing-business": "Existing business",
} as const;

// Keep the storage identity separate from the board key and the public URL.
export function pipelineDeal(record: Lead, origin: "lead" | "deal") {
  return {
    ...record,
    id: `${origin}:${record.id}`,
    recordId: record.id,
    origin,
    href: `/deals/${encodeURIComponent(record.id)}${origin === "lead" ? "?source=lead" : ""}`,
  };
}

export function combinedDeals(deals: Lead[], leads: Lead[]) {
  return [
    ...deals.map((record) => pipelineDeal(record, "deal")),
    ...leads.map((record) => pipelineDeal(record, "lead")),
  ];
}
