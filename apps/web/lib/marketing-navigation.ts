import type { NavSection } from "@herbal/config";

export const marketingMenu: NavSection = {
  label: "Marketing",
  items: [
    { label: "Marketing Dashboard", href: "/marketing/dashboard", icon: "chart" },
    { label: "Campaigns", href: "/marketing/campaigns", icon: "megaphone" },
    { label: "Audience Management", href: "/marketing/audience", icon: "users" },
    { label: "Email Marketing", href: "/marketing/email-marketing", icon: "mail" },
    { label: "WhatsApp Marketing", href: "/marketing/whatsapp-marketing", icon: "megaphone" },
    { label: "Lead Generation", href: "/marketing/lead-generation", icon: "target" },
    { label: "Events & Exhibitions", href: "/marketing/events", icon: "calendar-days" },
    { label: "Marketing Automation", href: "/marketing/automation", icon: "sparkles" },
    { label: "Marketing Reports", href: "/marketing/reports", icon: "chart" },
  ],
};

export const marketingNavigation = [
  {
    label: "Marketing Channels",
    items: [
      ["email-marketing", "Email Marketing"],
      ["sms-marketing", "SMS Marketing"],
      ["whatsapp-marketing", "WhatsApp Marketing"],
      ["social-media-marketing", "Social Media Marketing"],
      ["google-ads", "Google Ads"],
      ["meta-ads", "Meta Ads"],
    ],
  },
  {
    label: "Audience Management",
    items: [
      ["all-audiences", "All Audiences"],
      ["customer-segments", "Customer Segments"],
      ["marketing-lists", "Marketing Lists"],
      ["lead-sources", "Lead Sources"],
      ["lead-scoring", "Lead Scoring"],
    ],
  },
  {
    label: "Lead Generation",
    items: [
      ["landing-pages", "Landing Pages"],
      ["form-builder", "Form Builder"],
      ["pop-up-builder", "Pop-up Builder"],
      ["web-to-lead", "Web-to-Lead"],
    ],
  },
  {
    label: "Marketing Automation",
    items: [
      ["customer-journeys", "Customer Journeys"],
      ["drip-campaigns", "Drip Campaigns"],
      ["workflow-builder", "Workflow Builder"],
      ["ab-testing", "A/B Testing"],
      ["automation-logs", "Automation Logs"],
    ],
  },
  {
    label: "Content Management",
    items: [
      ["email-templates", "Email Templates"],
      ["sms-templates", "SMS Templates"],
      ["whatsapp-templates", "WhatsApp Templates"],
      ["digital-asset-library", "Digital Asset Library"],
      ["marketing-calendar", "Marketing Calendar"],
    ],
  },
  {
    label: "Customer Engagement",
    items: [
      ["surveys-and-feedback", "Surveys and Feedback"],
      ["events-and-webinars", "Events and Webinars"],
      ["referral-programs", "Referral Programs"],
      ["loyalty-programs", "Loyalty Programs"],
      ["coupons-and-promotions", "Coupons and Promotions"],
    ],
  },
  {
    label: "Budget Management",
    items: [
      ["marketing-budget", "Marketing Budget"],
      ["campaign-expenses", "Campaign Expenses"],
      ["channel-wise-expenses", "Channel-wise Expenses"],
      ["budget-vs-actual", "Budget vs Actual"],
    ],
  },
] as const;

export type MarketingSectionId =
  | "email-marketing"
  | "whatsapp-marketing"
  | "website-inquiries"
  | "trade-shows"
  | "customer-segments"
  | "reports";

export const marketingSectionMeta: Record<MarketingSectionId, { label: string; description: string }> = {
  "email-marketing": { label: "Email Marketing", description: "Compose and send bulk email campaigns to CRM contacts." },
  "whatsapp-marketing": { label: "WhatsApp Marketing", description: "Review WhatsApp campaigns and plan new drafts." },
  "website-inquiries": { label: "Website Inquiries", description: "Leads captured from website inquiries." },
  "trade-shows": { label: "Trade Shows", description: "Leads captured from trade shows and expos." },
  "customer-segments": { label: "Customer Segments", description: "Customer groups by business type." },
  reports: { label: "Marketing Reports", description: "Lead source performance and conversion." },
};

export const marketingSections = Object.keys(marketingSectionMeta) as MarketingSectionId[];

export function isMarketingSection(value: string): value is MarketingSectionId {
  return Object.hasOwn(marketingSectionMeta, value);
}
