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
  clinic: "Clinic / Laboratory",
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

export interface CompanyDirectoryEntry {
  id: string;
  name: string;
  contacts: { id: string; name: string }[];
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

export interface DealDetails {
  type?: "new-business" | "existing-business";
  nextStep?: string;
  campaignSource?: string;
  contactName?: string;
}

export interface LeadDetails {
  deal?: DealDetails;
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
  probability: number | null;
  actualCloseAt?: ISODate;
  ownerName?: string;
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

export const chemicalProductCategories = [
  { id: "reagents", label: "Reagents", accent: "#176b8a", tint: "#a7dfef" },
  { id: "solvents", label: "Solvents", accent: "#2d5392", tint: "#aac5ef" },
  { id: "standards", label: "Reference Standards", accent: "#654ba0", tint: "#cebdee" },
  { id: "polymers", label: "Polymers", accent: "#28586e", tint: "#acd6e2" },
  { id: "additives", label: "Additives", accent: "#a56428", tint: "#f2d0a6" },
  { id: "inorganics", label: "Inorganic Chemicals", accent: "#23776d", tint: "#b2e3de" },
  { id: "other-chemicals", label: "Other Chemicals", accent: "#4d6080", tint: "#c9d5e7" },
] as const;

export const legacyProductCategories = ["adaptogens", "immunity", "digestive", "skin-hair", "women", "mens", "bulk"] as const;
export const chemicalProductForms = ["solid", "liquid", "powder", "solution", "granules", "pellets", "gas", "other"] as const;
export const legacyProductForms = ["capsules", "tincture", "tea", "oil", "syrup"] as const;

export type ProductCategory = (typeof chemicalProductCategories)[number]["id"] | (typeof legacyProductCategories)[number];
export type ProductForm = (typeof chemicalProductForms)[number] | (typeof legacyProductForms)[number];

export function isChemicalCategory(category: string) {
  return chemicalProductCategories.some(({ id }) => id === category);
}

export function productCategoryLabel(category: string) {
  return chemicalProductCategories.find(({ id }) => id === category)?.label ?? "Legacy Catalogue";
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  botanicalName: string;
  chemicalName?: string;
  casNumber?: string;
  grade?: string;
  lotNumber?: string;
  sdsUrl?: string;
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

export type SalesActivityKind = "call-connected" | "call-no-answer" | "call-other" | "call-scheduled" | "email" | "meeting" | "task" | "note";

export interface SalesActivityInput {
  kind: SalesActivityKind;
  title: string;
  detail?: string;
  recordKind?: DocumentRecordKind;
  recordId?: string;
}

export interface MeetingDetails {
  startsAt: ISODate;
  durationMinutes: number;
  attendeeCount?: number;
  platform?: string;
  joinUrl?: string;
  recordingUrl?: string;
}

export interface SaveMeetingInput extends MeetingDetails {
  title: string;
}

export type CallDirection = "inbound" | "outbound";
export type CallOutcome = "scheduled" | "connected" | "voicemail" | "no-answer" | "demo-booked" | "other";

export interface CallDetails {
  when: ISODate;
  direction: CallDirection;
  outcome: CallOutcome;
  contactName: string;
  company?: string;
  durationSeconds?: number;
  recordingUrl?: string;
}

export interface SaveCallInput extends CallDetails {
  contactId?: string | null;
  notes?: string;
}

export interface SalesActivityEntry extends SalesActivityInput {
  id: string;
  actorId: string;
  actor: string;
  createdAt: ISODate;
  meeting?: MeetingDetails;
  call?: CallDetails;
  link?: DocumentLink;
}

/* ------------------------------ Charts ---------------------------- */

export interface ChartPoint {
  label: string;
  value: number;
  secondary?: number;
}

export const leadStages: readonly { id: Exclude<LeadStage, "lost">; label: string; accent: string; probability?: number }[] = [
  { id: "new", label: "New", accent: "#7C8B84" },
  { id: "contacted", label: "Contacted", accent: "#3E7CB1" },
  { id: "qualified", label: "Qualified", accent: "#8A6BBE" },
  { id: "proposal", label: "Proposal", accent: "#C58A2C" },
  { id: "negotiation", label: "Negotiation", accent: "#D97757" },
  { id: "won", label: "Won", accent: "#2F7A54" },
];

export type ForecastPeriod = "month" | "quarter";

export interface DealForecast {
  target?: number;
  closedWon: number;
  weightedOpen: number;
  projected: number;
  remaining?: number;
  undatedWins: number;
  rows: {
    deal: Lead;
    closeDay?: string;
    probability?: number;
    weighted?: number;
    usesStageProbability?: boolean;
  }[];
}

export interface ForecastTarget {
  ownerId: string;
  amount: number;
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

export type DocumentCategory = "proposal" | "contract" | "marketing" | "billing" | "onboarding";
export type DocumentRecordKind = "deal" | "company" | "contact";

export interface DocumentLink {
  kind: DocumentRecordKind;
  id: string;
  name: string;
}

export interface CrmDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  mimeType: string;
  size: number;
  template: boolean;
  link: DocumentLink | null;
  uploadedBy: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
  canEdit: boolean;
}

export type TaskPriority = "low" | "medium" | "high";
export type TaskStatus = "todo" | "in-progress" | "done";
export type TaskRecordKind = "lead" | DocumentRecordKind;

export interface TaskLink {
  kind: TaskRecordKind;
  id: string;
  name: string;
}

export interface CrmTask {
  id: string;
  title: string;
  description: string;
  assigneeId: string | null;
  assigneeName: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  dueAt: ISODate | null;
  completedAt: ISODate | null;
  link: TaskLink | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface SaveTaskInput {
  title: string;
  description: string;
  assigneeId: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  dueAt: ISODate | null;
  recordKind: TaskRecordKind | null;
  recordId: string | null;
}

export type MailFolder = "inbox" | "sent" | "drafts" | "scheduled";
export interface MailMessage {
  id: string;
  subject: string;
  body: string;
  address?: string;
  senderName: string;
  folder: MailFolder;
  read: boolean;
  starred: boolean;
  archived: boolean;
  trashed: boolean;
  createdAt: ISODate;
  scheduledAt?: ISODate;
}

export interface SaveMailInput {
  subject: string;
  body: string;
  address: string;
  senderName?: string;
  action: "draft" | "schedule" | "log-sent" | "log-received";
  scheduledAt?: ISODate;
}

export interface MailChanges {
  ids: string[];
  read?: boolean;
  starred?: boolean;
  archived?: boolean;
  trashed?: boolean;
}

export interface BulkMailRecipient {
  key: string;
  name: string;
  company: string | null;
  address: string;
  segment: "customer" | "recent-lead";
}

export interface BulkMailDraft {
  subject: string;
  subjectB?: string;
  body: string;
  personalize: boolean;
  trackEngagement?: boolean;
  signatureId?: string | null;
  recipientKeys: string[];
  scheduledAt?: ISODate;
}

export interface BulkMailCampaign extends BulkMailDraft {
  id: string;
  status: "draft" | "queued" | "sending" | "finished" | "attention";
  sent: number;
  failed: number;
  skipped: number;
  updatedAt: ISODate;
}

export type MailTrackingKind = "open" | "click" | "reply";

export interface MailTrackingSummary {
  trackingAvailable: boolean;
  sent: number;
  trackedSent: number;
  bulkSent: number;
  opens: number;
  clicks: number;
  replies: number;
  events: {
    id: string;
    kind: MailTrackingKind;
    createdAt: ISODate;
    recipient: string;
    subject: string;
    linkHost?: string;
  }[];
}

export interface SaveMailSignatureInput {
  name: string;
  body: string;
  linkLabel?: string;
  linkUrl?: string;
  isDefault: boolean;
}

export interface MailSignature extends SaveMailSignatureInput {
  id: string;
}
