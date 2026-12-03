import type { LeadSource } from "@herbal/types";

export const leadSourceLabels: Record<LeadSource, string> = {
  unknown: "Unspecified",
  website: "Website",
  referral: "Referral",
  instagram: "Instagram",
  expo: "Expo",
  whatsapp: "WhatsApp",
  "cold-call": "Cold call",
  marketplace: "Marketplace",
};
