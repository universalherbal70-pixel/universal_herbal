import type { Lead, LeadStage } from "@herbal/types";

export function dealTimelineRecords(record: Lead) {
  const details = record.details;
  return [
    ...(details?.deal?.contactTimeline ? details.linkedContactIds ?? [] : []).slice(0, 1).map(id => "contact:" + id),
    ...(details?.deal?.companyTimeline ? details.linkedCompanyIds ?? [] : []).slice(0, 1).map(id => "company:" + id),
  ];
}

export const dealStages = [
  { id: "new", label: "Lead In", accent: "#3978a6" },
  { id: "qualified", label: "Qualified", accent: "#8a6bbe" },
  { id: "proposal", label: "Proposal", accent: "#c58a2c" },
  { id: "negotiation", label: "Negotiation", accent: "#d97757" },
  { id: "won", label: "Closed Won", accent: "#2f7a54" },
  { id: "lost", label: "Closed Lost", accent: "#a65c6d" },
] as const;

export type DealStage = (typeof dealStages)[number]["id"];

// Both "new" and "contacted" are grouped under the Lead In column.
export function dealStage(stage: LeadStage): DealStage;
export function dealStage(stage: string): string;
export function dealStage(stage: string) {
  return stage === "contacted" ? "new" : stage;
}

export function dealStageLabel(stage: LeadStage) {
  return dealStages.find(item => item.id === dealStage(stage))!.label;
}

// Stages selectable when adding or editing a deal. "New" and "Contacted" are
// distinct records that both appear in the Lead In column.
export const dealFormStages: readonly { id: LeadStage; label: string; column: DealStage }[] = [
  { id: "new", label: "New (Lead In)", column: "new" },
  { id: "contacted", label: "Contacted (Lead In)", column: "new" },
  { id: "qualified", label: "Qualified", column: "qualified" },
  { id: "proposal", label: "Proposal", column: "proposal" },
  { id: "negotiation", label: "Negotiation", column: "negotiation" },
  { id: "won", label: "Closed Won", column: "won" },
  { id: "lost", label: "Closed Lost", column: "lost" },
];

export function defaultDealFormStage(requested?: string | null): LeadStage {
  return dealFormStages.find(({ id, column }) => id === requested || column === requested)?.id ?? "new";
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
