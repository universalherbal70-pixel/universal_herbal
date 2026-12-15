export const campaignNavigation = {
  label: "Campaigns",
  items: [
    ["all-campaigns", "All Campaigns"],
    ["campaign-builder", "Campaign Builder"],
    ["active-campaigns", "Active Campaigns"],
    ["scheduled-campaigns", "Scheduled Campaigns"],
    ["campaign-templates", "Campaign Templates"],
  ],
} as const;

export type CampaignSectionId =
  | "all-campaigns"
  | "active-campaigns"
  | "scheduled-campaigns"
  | "campaign-templates";

export const campaignSectionMeta: Record<CampaignSectionId, { label: string; description: string }> = {
  "all-campaigns": { label: "All Campaigns", description: "Every campaign across email, SMS, WhatsApp, and paid channels." },
  "active-campaigns": { label: "Active Campaigns", description: "Campaigns that are currently running." },
  "scheduled-campaigns": { label: "Scheduled Campaigns", description: "Campaigns queued to start in the future." },
  "campaign-templates": { label: "Campaign Templates", description: "Reusable starting points for new campaigns." },
};

export const campaignSections = Object.keys(campaignSectionMeta) as CampaignSectionId[];

export function isCampaignSection(value: string): value is CampaignSectionId {
  return Object.hasOwn(campaignSectionMeta, value);
}
