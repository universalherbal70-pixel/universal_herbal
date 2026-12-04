export const brand = {
  name: "Chemical Samples",
  product: "Chemical Sample CRM",
  shortName: "CS",
  tagline: "Sample catalogue, inventory and sales.",
  supportEmail: "care@universalherbal.com",
  supportPhone: "+91 98200 44120",
  website: "https://universalherbal.com",
  currency: "INR",
  locale: "en-IN",
  timezone: "Asia/Kolkata",
} as const;

export const warehouseLocations = ["Mumbai", "Bengaluru", "Delhi", "Pune", "Hyderabad"] as const;

export type NavIcon =
  | "layout-dashboard"
  | "users"
  | "building"
  | "briefcase"
  | "trending-up"
  | "file-text"
  | "clipboard-check"
  | "calendar-days"
  | "phone"
  | "mail"
  | "target"
  | "megaphone"
  | "package"
  | "warehouse"
  | "receipt"
  | "wallet"
  | "chart"
  | "sparkles"
  | "settings";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  badge?: "leads" | "orders" | "stock";
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const activityNavigation: NavItem[] = [
  { label: "All Activities", href: "/activity/all", icon: "clipboard-check" },
  { label: "Tasks", href: "/activity/tasks", icon: "clipboard-check" },
  { label: "Meetings", href: "/activity/meetings", icon: "calendar-days" },
  { label: "Calls", href: "/activity/calls", icon: "phone" },
  { label: "Email", href: "/activity/email", icon: "mail" },
];

export const navigation: NavSection[] = [
  {
    label: "CRM",
    items: [
      { label: "Overview", href: "/dashboard", icon: "layout-dashboard" },
    ],
  },
  {
    label: "Sales",
    items: [
      { label: "Leads", href: "/leads", icon: "target", badge: "leads" },
      { label: "Customers", href: "/customers", icon: "users" },
      { label: "Accounts", href: "/accounts", icon: "building" },
      { label: "Deals", href: "/deals", icon: "briefcase" },
      { label: "Forecast", href: "/forecasts", icon: "trending-up" },
      { label: "Documents", href: "/documents", icon: "file-text" },
      { label: "Company", href: "/company", icon: "building" },
    ],
  },
  {
    label: "Activity",
    items: activityNavigation,
  },
  {
    label: "Inventory",
    items: [
      { label: "Chemical Samples", href: "/products", icon: "package" },
      { label: "Stock levels", href: "/inventory", icon: "warehouse", badge: "stock" },
      { label: "Orders", href: "/orders", icon: "receipt", badge: "orders" },
      { label: "Payments", href: "/payments", icon: "wallet" },
    ],
  },
  {
    label: "Marketing",
    items: [],
  },
  {
    label: "Reports & Goals",
    items: [
      { label: "Reports & Analytics", href: "/reports", icon: "chart" },
      { label: "Goals", href: "/goals", icon: "target" },
    ],
  },
];

export { leadStages } from "@herbal/types";

export { chemicalProductCategories as productCategories } from "@herbal/types";

export const orderStatuses = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
