/* ------------------------------------------------------------------ */
/*  Universal Herbal CRM — shared domain types                         */
/* ------------------------------------------------------------------ */

export type ISODate = string;

export type UserRole = "owner" | "admin" | "manager" | "sales" | "fulfillment";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarColor: string;
  initials: string;
  phone?: string;
  territory?: string;
  lastActiveAt: ISODate;
}

export interface SalesRepPerformance {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  leadCount: number;
}

/* ----------------------------- Customers -------------------------- */

export const customerTypeLabels = {
  distributor: "Distributor",
  wholesaler: "Wholesaler",
  retailer: "Retailer",
  manufacturer: "Manufacturer",
  hospital: "Hospital",
  pharmacy: "Pharmacy",
  clinic: "Ayurvedic Clinic",
  wellness: "Wellness Centre",
  supplier: "Supplier",
  "business-partner": "Business Partner",
  "corporate-customer": "Corporate Customer",
  retail: "Individual Customer",
} as const;

export type CustomerType = keyof typeof customerTypeLabels;
export const customerTypes = Object.keys(customerTypeLabels) as [CustomerType, ...CustomerType[]];

export type CustomerStatus = "active" | "vip" | "at-risk" | "new" | "inactive";

export interface Address {
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export type BusinessAddress = Partial<Address> & {
  building?: string;
  latitude?: number;
  longitude?: number;
};

export interface BusinessAccountInput {
  name: string;
  ownerId?: string;
  parentId?: string;
  site?: string;
  number?: string;
  type?: CustomerType;
  industry?: string;
  annualRevenue?: number;
  rating?: string;
  phone?: string;
  email?: string;
  fax?: string;
  website?: string;
  ticker?: string;
  ownership?: string;
  employees?: number;
  sicCode?: string;
  billingAddress?: BusinessAddress;
  shippingAddress?: BusinessAddress;
}

export interface BusinessAccount extends BusinessAccountInput {
  id: string;
  ownerName?: string;
  parentName?: string;
}

export interface CustomerContactDetails {
  salutation?: string;
  firstName?: string;
  lastName?: string;
  vendorName?: string;
  title?: string;
  department?: string;
  otherPhone?: string;
  homePhone?: string;
  mobile?: string;
  fax?: string;
  assistant?: string;
  assistantPhone?: string;
  dateOfBirth?: string;
  leadSource?: LeadSource;
  mailingBuilding?: string;
  mailingLatitude?: number;
  mailingLongitude?: number;
  otherAddress?: Partial<Pick<Address, "country" | "line1" | "city" | "state" | "postalCode">> & {
    building?: string;
    latitude?: number;
    longitude?: number;
  };
}

export interface Customer {
  id: string;
  name: string;
  company?: string;
  website?: string;
  contactDetails?: CustomerContactDetails;
  email: string;
  phone: string;
  type: CustomerType;
  status: CustomerStatus;
  city: string;
  state: string;
  address: Address;
  lifetimeValue: number;
  ordersCount: number;
  lastOrderAt: ISODate | null;
  createdAt: ISODate;
  ownerId: string;
  ownerName?: string;
  tags: string[];
  notes?: string;
  accent: string;
  initials: string;
}

/* ------------------------------- Leads ---------------------------- */

export type LeadStage =
  | "new"
  | "contacted"
  | "qualified"
  | "proposal"
  | "negotiation"
  | "won"
  | "lost";

export type LeadSource =
  | "unknown"
  | "website"
  | "referral"
  | "instagram"
  | "expo"
  | "whatsapp"
  | "cold-call"
  | "marketplace";

export interface LeadDetails {
  salutation?: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  fax?: string;
  mobile?: string;
  website?: string;
  industry?: string;
  employees?: number;
  annualRevenue?: number;
  rating?: string;
  emailOptOut?: boolean;
  skypeId?: string;
  secondaryEmail?: string;
  address?: BusinessAddress;
}

export interface Lead {
  id: string;
  name: string;
  company?: string;
  details?: LeadDetails;
  email: string;
  phone: string;
  stage: LeadStage;
  source: LeadSource;
  value: number;
  probability: number;
  ownerId: string;
  city: string;
  createdAt: ISODate;
  expectedCloseAt: ISODate;
  tags: string[];
  notes?: string;
  accent: string;
  initials: string;
}

/* ----------------------------- Products --------------------------- */

export type ProductCategory =
  | "adaptogens"
  | "immunity"
  | "digestive"
  | "skin-hair"
  | "women"
  | "mens"
  | "bulk";

export type ProductForm = "capsules" | "powder" | "tincture" | "tea" | "oil" | "syrup";

export interface Product {
  id: string;
  sku: string;
  name: string;
  botanicalName: string;
  category: ProductCategory;
  form: ProductForm;
  price: number;
  cost: number;
  stock: number;
  reorderLevel: number;
  warehouse: string;
  status: "active" | "draft" | "archived";
  description: string;
  benefits: string[];
  accent: [string, string];
  unit: string;
  soldThisMonth: number;
  rating: number;
}

/* ---------------------------- Inventory --------------------------- */

export type StockHealth = "healthy" | "low" | "critical" | "out";

export interface InventoryMovement {
  id: string;
  productId: string;
  type: "in" | "out" | "adjustment";
  quantity: number;
  reference: string;
  warehouse: string;
  createdAt: ISODate;
  createdBy: string;
}

export interface StockItem {
  productId: string;
  productName: string;
  sku: string;
  warehouse: string;
  onHand: number;
  reserved: number;
  reorderLevel: number;
  health: StockHealth;
  accent: [string, string];
}

/* ------------------------------ Orders ---------------------------- */

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentStatus = "paid" | "partial" | "pending" | "refunded" | "overdue";

export type PaymentMethod = "upi" | "card" | "bank-transfer" | "cash" | "cod";

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  accent: [string, string];
}

export interface Order {
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  customerInitials: string;
  items: OrderItem[];
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  tax: number;
  shipping: number;
  discount: number;
  total: number;
  city: string;
  channel: "web" | "mobile" | "phone" | "store";
  createdAt: ISODate;
  expectedAt: ISODate;
  ownerId: string;
  note?: string;
}

/* ----------------------------- Payments --------------------------- */

export interface Payment {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerInitials: string;
  amount: number;
  orderTotal?: number;
  method: PaymentMethod;
  status: PaymentStatus;
  paidAt: ISODate | null;
  dueAt: ISODate;
  reference: string;
}

/* ----------------------------- Activity --------------------------- */

export type ActivityKind = "order" | "lead" | "customer" | "payment" | "stock" | "note";

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  actor: string;
  createdAt: ISODate;
  href?: string;
}

export type SalesActivityKind = "call-connected" | "call-no-answer" | "call-other" | "email" | "meeting" | "task";

export interface SalesActivityInput {
  kind: SalesActivityKind;
  title: string;
  detail?: string;
}

export interface SalesActivityEntry extends SalesActivityInput {
  id: string;
  actorId: string;
  actor: string;
  createdAt: ISODate;
}

/* ------------------------------ Charts ---------------------------- */

export interface ChartPoint {
  label: string;
  value: number;
  secondary?: number;
}

export interface MonthlyTarget {
  month: string;
  target: number;
  achieved: number;
}

export interface WorkspaceCharts {
  weeklyRevenue: ChartPoint[];
  monthlyTargets: MonthlyTarget[];
  customerGrowth: ChartPoint[];
}

export type MetricKey = keyof WorkspaceCharts;

export interface WorkspaceSettings {
  name: string;
  email: string;
  phone: string;
  businessName: string;
  gstin: string;
  address: string;
  currency: string;
  lowStockAlerts: boolean;
  weeklyDigest: boolean;
  orderNotifications: boolean;
}

export interface InsightsSummary {
  revenue: number;
  previousRevenue: number;
  revenueDelta: number;
  activeCustomers: number;
  pipeline: number;
  pipelineCount: number;
  conversion: number;
  openOrders: number;
  lowStock: number;
  outstanding: number;
  ytdRevenue: number;
  ytdPreviousRevenue: number;
  ytdRevenueDelta: number;
  averageOrderValue: number;
  orderCount: number;
  repeatCustomerRate: number;
  repeatCustomerCount: number;
  liveOrderValue: number;
  liveOrderCount: number;
}

export interface CategorySales {
  category: string;
  revenue: number;
  units: number;
  accent: string;
}

export interface RegionSales {
  region: string;
  revenue: number;
  share: number;
  accent: string;
}

export interface Kpi {
  id: string;
  label: string;
  value: number;
  display: string;
  delta: number;
  trend: "up" | "down";
  hint: string;
  spark: number[];
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

/* ------------------------------ Auth ------------------------------ */

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  initials: string;
  avatarColor: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

/** A single sign-in record from the MongoDB `users` audit collection. */
export interface LoginLogEntry {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  loggedInAt: ISODate;
  ip?: string;
  userAgent?: string;
}

/* --------------------------- Notifications -------------------------- */

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  href?: string;
  data?: Record<string, unknown> | null;
  readAt: ISODate | null;
  createdAt: ISODate;
}

export interface NotificationPreferences {
  inApp: boolean;
  email: boolean;
}

export type JobStatus = "queued" | "active" | "completed" | "failed";

export type ImportResource = "customers" | "leads" | "products";

export interface ImportJobRecord {
  id: string;
  userId: string;
  resource: ImportResource;
  fileName: string;
  status: JobStatus;
  total: number;
  processed: number;
  created: number;
  updated: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
  error?: string;
  createdAt: ISODate;
  startedAt?: ISODate | null;
  completedAt?: ISODate | null;
}

export type ExportResource =
  | "customers"
  | "leads"
  | "products"
  | "orders"
  | "payments"
  | "inventory"
  | "notifications";

export type ExportFormat = "csv" | "json";

export interface ExportJobRecord {
  id: string;
  userId: string;
  resource: ExportResource;
  format: ExportFormat;
  status: JobStatus;
  fileName: string;
  total: number;
  error?: string;
  createdAt: ISODate;
  completedAt?: ISODate | null;
}
