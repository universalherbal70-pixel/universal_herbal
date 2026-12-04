import { leadStages } from "@herbal/config";

type DealStageConfig = {
  id: (typeof leadStages)[number]["id"] | "lost";
  label: string;
  accent: string;
  probability?: number;
};

export const dealStages: readonly DealStageConfig[] = [
  ...leadStages.filter((stage) => stage.id !== "new" && stage.id !== "contacted"),
  { id: "lost", label: "Lost", accent: "#a65c6d" },
] as const;

export type DealStage = (typeof dealStages)[number]["id"];

export const dealTypeLabels = {
  "new-business": "New business",
  "existing-business": "Existing business",
} as const;
