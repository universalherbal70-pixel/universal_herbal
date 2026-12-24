import type { Lead, LeadStage } from "@herbal/types";

export const dealStages = [
  { id: "new", label: "Lead In", accent: "#3978a6" },
  { id: "qualified", label: "Qualified", accent: "#8a6bbe" },
  { id: "proposal", label: "Proposal", accent: "#c58a2c" },
  { id: "negotiation", label: "Negotiation", accent: "#d97757" },
  { id: "won", label: "Closed Won", accent: "#2f7a54" },
  { id: "lost", label: "Closed Lost", accent: "#a65c6d" },
] as const;

export type DealStage = (typeof dealStages)[number]["id"];

// Older deals used "contacted" for the retired Discovery step.
export function dealStage(stage: LeadStage): DealStage;
export function dealStage(stage: string): string;
export function dealStage(stage: string) {
  return stage === "contacted" ? "proposal" : stage;
}

export function dealStageLabel(stage: LeadStage) {
  return dealStages.find(item => item.id === dealStage(stage))!.label;
}

export const dealTypeLabels = {
  "new-business": "New business",
  "existing-business": "Existing business",
} as const;

// Keep the storage identity separate from the board key and the public URL.
export function pipelineDeal(record: Lead) {
  return {
    ...record,
    stage: dealStage(record.stage),
    id: `deal:${record.id}`,
    recordId: record.id,
    href: `/deals/${encodeURIComponent(record.id)}`,
  };
}
