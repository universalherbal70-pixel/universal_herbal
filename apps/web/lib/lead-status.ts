import type { LeadStage } from "@herbal/types";

// Keep historical pipeline stages visible without rewriting stored records.
export function leadStatus(stage: LeadStage) {
  if (stage === "new" || stage === "contacted") return "new";
  return stage === "lost" ? "lost" : "qualified";
}

export const leadStatuses = [
  { id: "new", label: "New", accent: "#3978a6" },
  { id: "qualified", label: "Qualified", accent: "#2f7a54" },
  { id: "lost", label: "Unqualified", accent: "#b06a7a" },
] as const;

export function leadStatusLabel(stage: LeadStage) {
  return leadStatuses.find(item => item.id === leadStatus(stage))!.label;
}
