import type { NavSection } from "@herbal/config";

export const businessReports = {
  sales: "Sales Reports",
  products: "Product Reports",
  customers: "Customer Reports",
  inventory: "Inventory Reports",
  purchases: "Purchase Reports",
  "sample-conversion": "Sample Conversion",
  profitability: "Profitability Reports",
} as const;

export type BusinessReportKind = keyof typeof businessReports;

export const businessReportNavigation: NavSection = {
  label: "Reports & Analytics",
  items: Object.entries(businessReports).map(([slug, label]) => ({ label, href: `/reports/${slug}`, icon: "chart" })),
};

export const reportNavigation = [
  ["campaign-performance", "Campaign Performance"],
  ["channel-performance", "Channel Performance"],
  ["lead-generation", "Lead Generation Reports"],
  ["conversion-funnel", "Conversion Funnel"],
  ["marketing-attribution", "Marketing Attribution"],
  ["utm-manager", "UTM Manager"],
  ["website-analytics", "Website Analytics"],
  ["roi-reports", "ROI Reports"],
] as const;
