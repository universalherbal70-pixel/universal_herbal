export const brand = {
  name: "Universal Herbal",
  product: "Herbal CRM",
  shortName: "UH",
  tagline: "Goodness, grown & given.",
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
      { label: "Forecasts", href: "/forecasts", icon: "trending-up" },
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
      { label: "Products", href: "/products", icon: "package" },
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

export const leadStages = [
  { id: "new", label: "New", accent: "#7C8B84" },
  { id: "contacted", label: "Contacted", accent: "#3E7CB1" },
  { id: "qualified", label: "Qualified", accent: "#8A6BBE" },
  { id: "proposal", label: "Proposal", accent: "#C58A2C" },
  { id: "negotiation", label: "Negotiation", accent: "#D97757" },
  { id: "won", label: "Won", accent: "#2F7A54" },
] as const;

export const productCategories = [
  { id: "adaptogens", label: "Adaptogens", accent: "#3F7D5B" },
  { id: "immunity", label: "Immunity", accent: "#C58A2C" },
  { id: "digestive", label: "Digestive", accent: "#7A8F3C" },
  { id: "skin-hair", label: "Skin & Hair", accent: "#B06A6A" },
  { id: "women", label: "Women's Care", accent: "#A06B9A" },
  { id: "mens", label: "Men's Care", accent: "#4E7A8A" },
  { id: "bulk", label: "Bulk / Trade", accent: "#8A7A5A" },
] as const;

export const orderStatuses = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
