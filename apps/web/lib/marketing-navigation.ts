import type { NavSection } from "@herbal/config";

export const marketingMenu: NavSection = {
  label: "Marketing",
  items: [
    { label: "Campaigns", href: "/sales/campaigns", icon: "megaphone" },
    { label: "Email Marketing", href: "/marketing/email-marketing", icon: "mail" },
    { label: "WhatsApp Marketing", href: "/marketing/whatsapp-marketing", icon: "megaphone" },
    { label: "Website Inquiries", href: "/marketing/website-inquiries", icon: "target" },
    { label: "Trade Shows", href: "/marketing/trade-shows", icon: "calendar-days" },
    { label: "Customer Segments", href: "/marketing/customer-segments", icon: "users" },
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
