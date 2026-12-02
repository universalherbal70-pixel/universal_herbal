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
  | "target"
  | "megaphone"
  | "package"
  | "warehouse"
  | "receipt"
  | "wallet"
  | "chart"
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

export const navigation: NavSection[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: "layout-dashboard" },
      { label: "Customers", href: "/customers", icon: "users" },
      { label: "Leads", href: "/leads", icon: "target", badge: "leads" },
      { label: "Marketing", href: "/marketing", icon: "megaphone" },
    ],
  },
  {
    label: "Commerce",
    items: [
      { label: "Products", href: "/products", icon: "package" },
      { label: "Inventory", href: "/inventory", icon: "warehouse", badge: "stock" },
      { label: "Orders", href: "/orders", icon: "receipt", badge: "orders" },
      { label: "Payments", href: "/payments", icon: "wallet" },
    ],
  },
  {
    label: "Insight",
    items: [
      { label: "Reports", href: "/reports", icon: "chart" },
      { label: "Settings", href: "/settings", icon: "settings" },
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
