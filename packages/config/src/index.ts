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
  | "flask-conical"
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

export const productManagementNavigation: NavSection = {
  label: "Product",
  items: [
    { label: "All Products", href: "/products", icon: "package" },
    { label: "Product Categories", href: "/product-management/categories", icon: "target" },
    { label: "Brands & Principals", href: "/product-management/brands-principals", icon: "building" },
    { label: "INCI Names", href: "/product-management/inci-names", icon: "file-text" },
    { label: "Product Specifications", href: "/product-management/specifications", icon: "clipboard-check" },
    { label: "Product Applications", href: "/product-management/applications", icon: "flask-conical" },
    { label: "Product Pricing", href: "/product-management/pricing", icon: "receipt" },
    { label: "Packaging & Units", href: "/product-management/packaging-units", icon: "package" },
  ],
};

export const orderInvoicesNavItem: NavItem = {
  label: "Order Invoices",
  href: "/finance/invoices/saved",
  icon: "file-text",
};

export const orderPaymentsNavItem: NavItem = {
  label: "Order Payments",
  href: "/finance/order-payments",
  icon: "wallet",
};

export const vendorsNavItem: NavItem = {
  label: "Vendors",
  href: "/finance/vendors",
  icon: "building",
};

export const sharedFinanceItems: NavItem[] = [orderInvoicesNavItem, vendorsNavItem, orderPaymentsNavItem];

export const financeNavigation: NavSection = {
  label: "Finance",
  items: [
    ...sharedFinanceItems,
    { label: "Supplier Bills", href: "/finance/bills", icon: "receipt" },
    { label: "Payments Received", href: "/finance/payments-received", icon: "wallet" },
    { label: "Payments Made", href: "/finance/payments-made", icon: "wallet" },
    { label: "Credit Notes", href: "/finance/credit-notes", icon: "receipt" },
    { label: "Financial Reports", href: "/finance/reports", icon: "chart" },
    { label: "Customers & Suppliers", href: "/finance/contacts", icon: "users" },
  ],
};

export const automationNavigation: NavSection = {
  label: "Automation",
  items: [
    { label: "Workflows", href: "/automation/workflows", icon: "sparkles" },
    { label: "Workflow Builder", href: "/automation/workflow-builder", icon: "settings" },
    { label: "Assignment Rules", href: "/automation/assignment-rules", icon: "target" },
    { label: "Approval Processes", href: "/automation/approval-processes", icon: "clipboard-check" },
    { label: "Scheduled Actions", href: "/automation/scheduled-actions", icon: "calendar-days" },
    { label: "Notifications", href: "/automation/notifications", icon: "mail" },
    { label: "Execution History", href: "/automation/execution-history", icon: "chart" },
    { label: "Failed Jobs", href: "/automation/failed-jobs", icon: "file-text" },
  ],
};

export const supportNavigation: NavSection = {
  label: "Support",
  items: [
    { label: "Cases", href: "/support/cases", icon: "clipboard-check" },
    { label: "Solutions", href: "/support/solutions", icon: "file-text" },
  ],
};

export const activityNavigation: NavItem[] = [
  { label: "All Activities", href: "/activity/all", icon: "clipboard-check" },
  { label: "Tasks", href: "/activity/tasks", icon: "clipboard-check" },
  { label: "Meetings", href: "/activity/meetings", icon: "calendar-days" },
  { label: "Calls", href: "/activity/calls", icon: "phone" },
  { label: "Email", href: "/activity/email", icon: "mail" },
];

export const inventoryNavigation: NavSection = {
  label: "Inventory",
  items: [
    { label: "Chemical Samples", href: "/products", icon: "package" },
    { label: "Stock levels", href: "/inventory", icon: "warehouse", badge: "stock" },
    { label: "Quotes", href: "/inventory/quotes", icon: "file-text" },
    { label: "Sales Orders", href: "/orders", icon: "flask-conical", badge: "orders" },
    { label: "Adjustments & Returns", href: "/inventory/adjustments-returns", icon: "clipboard-check" },
  ],
};

export const purchasingNavigation: NavSection = {
  label: "Purchasing",
  items: [
    { label: "Purchase Requests", href: "/purchasing/requests", icon: "clipboard-check" },
    { label: "Request for Quotation", href: "/purchasing/rfq", icon: "file-text" },
    { label: "Supplier Quotations", href: "/purchasing/supplier-quotations", icon: "receipt" },
    { label: "Purchase Orders", href: "/inventory/purchase-orders", icon: "package" },
    { label: "Goods Receipt Note", href: "/purchasing/goods-receipts", icon: "warehouse" },
    { label: "Purchase Returns", href: "/purchasing/purchase-returns", icon: "receipt" },
    { label: "Purchase Approvals", href: "/purchasing/approvals", icon: "clipboard-check" },
  ],
};

export const warehouseNavigation: NavSection = {
  label: "Warehouse",
  items: [{ label: "Warehouse Stock", href: "/inventory/warehouses", icon: "warehouse" }],
};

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
    ],
  },
  {
    label: "Activity",
    items: activityNavigation,
  },
  inventoryNavigation,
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
