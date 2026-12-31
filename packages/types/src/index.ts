/* ------------------------------------------------------------------ */
/*  Universal Herbal CRM — shared domain types                         */
/* ------------------------------------------------------------------ */

export type ISODate = string;

export type ManagedRole = "sales" | "accountant" | "qc_executive" | "supplier" | "transporter" | "finance" | "sales_finance";
export type UserRole = "admin" | ManagedRole;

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
  createdAt?: ISODate;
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
  convertedLeadIds?: string[];
  linkedCompanyIds?: string[];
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
  createdBy?: { id: string; email: string };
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
  priority?: "Low" | "Medium" | "High";
  contactTimeline?: boolean;
  companyTimeline?: boolean;
  type?: "new-business" | "existing-business";
  nextStep?: string;
  campaignSource?: string;
  contactName?: string;
}

export interface LeadDetails {
  lineItems?: { productId: string; name: string; quantity: number }[];
  convertedLeadId?: string;
  linkedContactIds?: string[];
  linkedCompanyIds?: string[];
  deal?: DealDetails;
  requestedItem?: string;
  requestedProductId?: string;
  requestedQuantity?: number;
  salutation?: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  fax?: string;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  latitude?: number;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  longitude?: number;
  mobile?: string;
  website?: string;
  industry?: string;
  employees?: number;
  annualRevenue?: number;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  rating?: string;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  emailOptOut?: boolean;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  skypeId?: string;
  /** @deprecated Kept for reading historical lead records; not exposed on new lead creation. */
  secondaryEmail?: string;
  address?: BusinessAddress;
}

export type LeadStockStatus =
  | { match: "unmatched" | "ambiguous"; item: string; quantity?: number }
  | {
    match: "matched";
    item: string;
    quantity?: number;
    sku: string;
    warehouse: string;
    onHand: number;
    reorderLevel: number;
    health: StockHealth;
    shortfall: number;
    needsRestock: boolean;
  };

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

export type ProductCategory = (typeof chemicalProductCategories)[number]["id"] | (typeof legacyProductCategories)[number] | `custom-${string}`;
export type ProductForm = (typeof chemicalProductForms)[number] | (typeof legacyProductForms)[number];

export function isChemicalCategory(category: string) {
  return chemicalProductCategories.some(({ id }) => id === category) || /^custom-[a-f0-9-]{36}$/.test(category);
}

export function isProductCategory(category: unknown): category is ProductCategory {
  return typeof category === "string" && (isChemicalCategory(category) || legacyProductCategories.some((id) => id === category));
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
  brand?: string;
  principal?: string;
  inciName?: string;
  packaging?: string;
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
  voidedAt?: ISODate | null;
}

export interface StockItem {
  receivedOnHold?: number;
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
  name?: string;
  companyId?: string;
  quoteId?: string;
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
  courierPartner?: string;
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
  recordKind?: TaskRecordKind;
  recordId?: string;
}

export type MeetingOutcome = "scheduled" | "completed" | "rescheduled" | "no-show" | "cancelled";
export interface MeetingComment {
  author: string;
  text: string;
  createdAt: ISODate;
}

export interface MeetingDetails {
  outcome?: MeetingOutcome;
  location?: string;
  startsAt: ISODate;
  durationMinutes: number;
  attendeeCount?: number;
  platform?: string;
  joinUrl?: string;
  recordingUrl?: string;
}

export interface SaveMeetingInput extends MeetingDetails {
  description?: string;
  recordKind?: TaskRecordKind;
  recordId?: string;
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
  companyId?: string;
  contactId?: string | null;
  notes?: string;
}

export interface ActivityFeed {
  entries: SalesActivityEntry[];
  tasks: CrmTask[];
  mail: MailMessage[];
  now: string;
  unavailable: string[];
}

export interface SalesActivityEntry extends SalesActivityInput {
  id: string;
  actorId: string;
  actor: string;
  createdAt: ISODate;
  meeting?: MeetingDetails;
  meetingComments?: MeetingComment[];
  call?: CallDetails;
  link?: TaskLink;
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
  openValue: number;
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
  role: string;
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
export type DocumentRecordKind = "lead" | "deal" | "company" | "contact";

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

export type TaskPriority = "none" | "low" | "medium" | "high";
export type TaskType = "call" | "email" | "todo";
export type TaskStatus = "todo" | "in-progress" | "waiting" | "done" | "deferred";
export type TaskRecordKind = DocumentRecordKind;

export interface TaskLink {
  kind: TaskRecordKind;
  id: string;
  name: string;
}

export interface CrmTask {
  taskType: TaskType;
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
  taskType?: TaskType;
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

export interface QuoteLine {
  id: string;
  productId?: string;
  product: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  tax: string;
}

export interface QuoteDraft {
  dealId?: string;
  id: string;
  number: string;
  title: string;
  customerId?: string;
  customer: string;
  contact: string;
  issuedOn: string;
  validUntil: string;
  currency: string;
  lines: QuoteLine[];
  notes?: string;
  showBrand: boolean;
  createdAt: string;
}

export interface QuoteRecord extends QuoteDraft {
  status: "Draft" | "Sent" | "Signed" | "Accepted" | "Rejected";
  owner: string;
  editable: boolean;
  opens: number;
  sentAt: string | null;
  signedAt: string | null;
  acceptedAt: string | null;
}

export interface QuoteDetails extends QuoteRecord {
  canAccept: boolean;
  chemicalSamples: Pick<Product, "id" | "sku" | "chemicalName" | "casNumber" | "grade" | "lotNumber" | "form" | "unit">[];
}

export interface QuoteOverviewData {
  rows: QuoteRecord[];
  now: string;
}

export interface CampaignOverviewData {
  total: number;
  metrics: { active: string; spend: string; leads: string; pipeline: string };
  rows: {
    id: string;
    name: string;
    channel: string;
    status: "Active" | "Scheduled" | "Completed";
    reach: string;
    leads: string;
    pipeline: string;
    roas: string;
  }[];
}

export type MailFolder = "inbox" | "sent" | "drafts" | "scheduled";
export interface MailMessage {
  contactId?: string;
  companyId?: string;
  quoteId?: string;
  quoteTotal?: string;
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
  companyId?: string;
  quoteId?: string;
  quoteTotal?: string;
  subject: string;
  body: string;
  address: string;
  senderName?: string;
  action: "send" | "draft" | "schedule" | "log-sent" | "log-received";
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
export type PurchaseOrderStatus = "draft" | "ordered";

export type InvoiceStatus = "created" | "draft" | "sent" | "paid" | "cancelled";

export type FinanceKind = "invoice" | "bill";

export interface FinanceOrder {
  id: string;
  number: string;
  party: string;
  total: number;
  items: { id?: string; name: string; sku: string; quantity: number; price: number; receivedQuantity?: number }[];
  billing?: { name: string; company: string | null; email: string; phone: string } & Address;
}

export interface FinanceDraft {
  dueOn: string;
  gstCents?: number;
  totalCents?: number;
  reference?: string;
  notes?: string;
}

export interface FinanceDocument {
  id: string;
  kind: FinanceKind;
  status: "draft" | "open";
  number: string;
  sourceNumber: string;
  salesOrderId: string | null;
  purchaseOrderId: string | null;
  party: string;
  dueOn: string;
  totalCents: number;
  paidCents: number;
  creditedCents: number;
  gstCents: number;
  creditedGstCents: number;
  reference: string | null;
  notes: string | null;
  sourceDetails?: Pick<FinanceOrder, "items" | "billing"> | null;
}

export interface FinancePaymentInput {
  amountCents: number;
  paidOn: string;
  method: string;
  reference: string;
}

export interface FinanceCreditInput {
  amountCents: number;
  gstCents?: number;
  reason: string;
}

export interface FinanceOverview {
  creditNotes: (FinanceCreditInput & {
    id: string;
    number: string;
    createdAt: string;
    actorName: string;
    document: Pick<FinanceDocument, "number" | "party" | "kind">;
  })[];
  salesOrders: FinanceOrder[];
  purchaseOrders: FinanceOrder[];
  documents: FinanceDocument[];
  payments: (FinancePaymentInput & { id: string; actorName: string; document: Pick<FinanceDocument, "number" | "party" | "kind"> })[];
  suppliers: Vendor[];
  customers: (NonNullable<FinanceOrder["billing"]> & { id: string })[];
  audit: { id: string; documentId: string; action: string; actorName: string; createdAt: string }[];
}

export interface InvoiceOptions {
  customers: Pick<Customer, "id" | "name" | "company">[];
  products: Pick<Product, "id" | "name" | "sku" | "price">[];
  orders: Pick<Order, "id" | "number" | "customerName" | "createdAt">[];
}

export interface InvoiceLineInput {
  productId: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
}

export interface InvoiceInput {
  subject: string;
  accountName: string;
  invoiceDate: string;
  dueDate?: string;
  salesCommission?: number;
  contactName?: string;
  dealName?: string;
  orderId?: string;
  purchaseOrder?: string;
  exciseDuty?: number;
  status: InvoiceStatus;
  billingAddress: BusinessAddress;
  shippingAddress: BusinessAddress;
  lines?: InvoiceLineInput[];
  adjustment?: number;
  terms?: string;
  description?: string;
}

export interface SavedInvoice extends Omit<InvoiceInput, "orderId" | "lines"> {
  id: string;
  number: string;
  ownerName: string;
  orderId: string | null;
  lines?: (InvoiceLineInput & { productName: string })[];
}

export interface VendorSupply {
  product: string;
  pricePaise: number;
  unit: string;
}

export type VendorDocumentKind = "SDS" | "TDS" | "COA";
export interface VendorDocument {
  id: string;
  kind: VendorDocumentKind;
  name: string;
  createdAt: string;
}

export interface VendorInput {
  supplies?: VendorSupply[];
  removeDocumentIds?: string[];
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  gstin?: string;
  paymentTerms?: string;
  leadTimeDays?: number;
  active?: boolean;
  notes?: string;
}

export interface Vendor {
  number?: number;
  supplies?: VendorSupply[];
  documents?: VendorDocument[];
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  gstin?: string | null;
  paymentTerms?: string | null;
  leadTimeDays?: number | null;
  active?: boolean;
  notes?: string | null;
}

export interface SupplierDirectoryEntry {
  name: string;
  vendor: Vendor | null;
  purchaseOrders: number;
  purchasingRecords: number;
  returns: number;
  bills: number;
  demo: boolean;
}

export const qualityRecordKinds = ["inspection", "lab-test", "issue"] as const;
export type QualityRecordKind = (typeof qualityRecordKinds)[number];
export const qualityRecordStatuses = {
  inspection: ["Pending", "Passed", "Failed"],
  "lab-test": ["Pending", "Passed", "Failed"],
  issue: ["Open", "In progress", "Resolved"],
} as const;

export interface QualityRecordInput {
  kind: QualityRecordKind;
  productId: string;
  subject: string;
  status: string;
  checkedOn: string;
  batch?: string | null;
  reference?: string | null;
  notes?: string | null;
  correctiveAction?: string | null;
}

export interface QualityRecord extends QualityRecordInput {
  purchaseItemId?: string | null;
  arrival?: { warehouse: string; quantity: number; releasedAt: string | null; lot: { expiresOn: string | null; retestOn: string | null } | null } | null;
  purchaseItem?: { order: { id: string; number: string; supplier: string } } | null;
  id: string;
  number: number;
  productName: string;
  sku: string;
  recordedBy: string;
  updatedAt: string;
}

export interface BatchIdentity {
  productId: string;
  batchNumber: string;
}

export interface BatchDetailsInput {
  expiresOn?: string | null;
  retestOn?: string | null;
  notes?: string | null;
}

export interface BatchEntry extends BatchIdentity, BatchDetailsInput {
  id: string | null;
  productName: string;
  sku: string;
  warehouse: string | null;
  sources: string[];
  expiryStatus: "no-date" | "expired" | "due-soon" | "current";
  retestDue: boolean;
}

export interface WarehouseArrival {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  warehouse: string;
  quantity: number;
  supplier: string;
  order: string;
  grn: string;
  receivedOn: string;
  batch: string | null;
  expiresOn: string | null;
  retestOn: string | null;
  status: "Awaiting batch" | "Pending" | "Passed" | "Failed";
  releasedAt: string | null;
  inspectionNumber: number | null;
}

export interface BatchActivity extends BatchIdentity {
  inspectionNumber?: number;
  supplier?: string;
  purchaseOrder?: string;
  id: string;
  productName: string;
  sku: string;
  source: string;
  reference: string | null;
  occurredOn: string | null;
  status: string | null;
}

export interface BatchOverview {
  batches: BatchEntry[];
  activity: BatchActivity[];
}

export interface PurchaseOrderAddress {
  country?: string;
  building?: string;
  street?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
}

export interface GoodsReceiptInput {
  transporter: string;
  receiptNumber: string;
  receivedOn: string;
  vehicleNumber?: string;
  notes?: string;
  lines: { itemId: string; quantity: number }[];
}

export interface GoodsReceipt extends Omit<GoodsReceiptInput, "lines" | "vehicleNumber" | "notes"> {
  id: string;
  recordedBy: string;
  createdAt: string;
  vehicleNumber: string | null;
  notes: string | null;
  lines: (GoodsReceiptInput["lines"][number] & { name: string; sku: string })[];
}

export interface PurchaseOrderDetails {
  owner?: string;
  subject?: string;
  requisitionNumber?: string;
  trackingNumber?: string;
  contact?: string;
  orderDate?: string;
  carrier?: string;
  exciseDuty?: number;
  salesCommission?: number;
  adjustment?: number;
  billingAddress?: PurchaseOrderAddress;
  shippingAddress?: PurchaseOrderAddress;
}

export interface PurchaseOrderDraft {
  supplier: string;
  status: PurchaseOrderStatus;
  expectedOn?: string;
  notes?: string;
  details?: PurchaseOrderDetails;
  items: { productId: string; quantity: number; unitCost: number; description?: string | null }[];
}

export interface PurchaseShipment {
  grn: string;
  arrangement: string | null;
  carrier: string | null;
  lr: string | null;
  vehicle: string | null;
  dispatchedAt: string | null;
  transitAt: string | null;
  tracking: string | null;
}

export interface PurchaseOrder extends Omit<PurchaseOrderDraft, "items" | "expectedOn" | "notes"> {
  id: string;
  approvedAt?: string | null;
  shipment?: PurchaseShipment | null;
  receiptCount?: number;
  number: string;
  expectedOn: string | null;
  notes: string | null;
  total: number;
  sourceQuotation?: { id: string; number: number; sourceNumber: number | null } | null;
  quotedAmountCents?: number | null;
  createdAt: string;
  items: (PurchaseOrderDraft["items"][number] & { id: string; name: string; sku: string; receivedQuantity?: number })[];
}

export const supportPriorities = ["low", "medium", "high"] as const;
export const supportStatuses = ["open", "pending", "resolved"] as const;
export const supportChannels = ["Email", "Phone", "Chat", "In person"] as const;

export interface SupportCaseInput {
  orderId: string;
  subject: string;
  channel: (typeof supportChannels)[number];
  category: string;
  priority: (typeof supportPriorities)[number];
  body: string;
}

export interface SupportCase extends Omit<SupportCaseInput, "body" | "orderId"> {
  orderId: string | null;
  order: { number: string } | null;
  customer: string;
  contact: string;
  id: string;
  number: number;
  status: (typeof supportStatuses)[number];
  assigneeId: string | null;
  assigneeName: string | null;
  responseDueAt: string;
  firstResponseAt: string | null;
  satisfaction: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  author: string;
  body: string;
  customer: boolean;
  createdAt: string;
}

export interface SupportCaseDetail extends SupportCase {
  messages: SupportMessage[];
}

export interface SupportSolutionInput {
  title: string;
  category: string;
  body: string;
}

export interface SupportSolution extends SupportSolutionInput {
  id: string;
  updatedAt: string;
}

export const productReturnKinds = ["customer", "supplier"] as const;
export type ProductReturnKind = (typeof productReturnKinds)[number];

export const productReturnStockStatuses = {
  customer: ["Awaiting receipt", "Received · On Hold", "Restocked", "Disposed"],
  supplier: ["On Hold", "Sent to Vendor", "Received by Vendor"],
} as const;

export const productReturnCreditStatuses = {
  customer: ["Pending", "Customer Credit Recorded", "No Credit Required"],
  supplier: ["Pending", "Vendor Credit Recorded", "No Credit Required"],
} as const;

export interface ProductReturnInput {
  requestId: string;
  kind: ProductReturnKind;
  returnedOn: string;
  party: string;
  warehouse: string;
  originalDocument: string;
  linkedDocumentId?: string;
  reference?: string;
  notes?: string;
  lines: { productId: string; batch: string; quantity: number }[];
}

export interface ProductReturn {
  id: string;
  number: number;
  kind: ProductReturnKind;
  returnedOn: string;
  party: string;
  warehouse: string;
  originalDocument: string;
  linkedDocumentLabel: string | null;
  reference: string | null;
  notes: string | null;
  stockStatus: string;
  creditStatus: string;
  lines: (ProductReturnInput["lines"][number] & { id: string; productName: string; sku: string })[];
  attachments: { id: string; name: string; size: number; mimeType: string }[];
}

export interface JobWorkDispatchInput {
  id: string;
  processor: string;
  material: string;
  quantity: string;
  dispatchedOn: string;
  courier?: string;
  tracking?: string;
}

export interface JobWorkDispatch extends Omit<JobWorkDispatchInput, "courier" | "tracking"> {
  number: number;
  courier: string | null;
  tracking: string | null;
  receivedAt: string | null;
}

export interface ProductReturnOptions {
  documents: { id: string; kind: ProductReturnKind; label: string }[];
  vendors: string[];
}

export const sampleTrialStatuses = ["Requested", "Awaiting approval", "Awaiting dispatch", "Packed", "Dispatched", "Delivered", "Testing in progress", "Trial complete"] as const;
// Earlier sample orders used separate allocation and packaging queues.
export function sampleProgressStatus(status: string) {
  return status === "Material allocation" || status === "Packaging" ? "Awaiting dispatch" : status;
}

export const sampleConversionStatuses = ["Pending", "Converted", "Rejected"] as const;

export interface SampleRequestInput {
  discussion?: string | null;
  samplingNotes?: string | null;
  followUpNotes?: string | null;
  customerId: string;
  contactPerson: string;
  productId: string;
  quantity: string;
  application: string;
  requestedOn: string;
  assigneeId: string;
  batchNumber: string | null;
  dispatchedOn: string | null;
  trackingNumber: string | null;
  trialStatus: (typeof sampleTrialStatuses)[number];
  feedback: string | null;
  followUpOn: string | null;
  conversionStatus: (typeof sampleConversionStatuses)[number];
}

export interface SampleRequest extends SampleRequestInput {
  groupId?: string | null;
  companyId?: string | null;
  courierPartner?: string | null;
  id: string;
  number: number;
  customerName: string;
  productName: string;
  productSku: string;
  assigneeName: string;
}

export const purchasingRecordKinds = ["requests", "rfq", "supplier-quotations"] as const;
export type PurchasingRecordKind = (typeof purchasingRecordKinds)[number];

export const purchasingStatuses = {
  requests: ["Pending Approval", "Approved", "Converted to RFQ / PO"],
  rfq: ["Issued"],
  "supplier-quotations": ["Received", "Shortlisted", "Declined"],
} as const;

export function nextPurchaseRequestStatus(status: string, isAdmin: boolean) {
  switch (status) {
    case "Draft":
    case "Submitted":
    case "Pending Approval": return isAdmin ? "Approved" : undefined;
    default: return undefined;
  }
}

export interface PurchasingRecordInput {
  kind: PurchasingRecordKind;
  subject: string;
  supplier?: string | null;
  sourceId?: string | null;
  reference?: string | null;
  dueOn?: string | null;
  amountCents?: number | null;
  status?: string;
  notes?: string | null;
}

export interface PurchasingRecord extends PurchasingRecordInput {
  id: string;
  number: number;
  status: string;
  sourceNumber: number | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  purchaseOrder?: { id: string; number: string } | null;
}

export const automationLeadSources = ["any", "unknown", "website", "referral", "instagram", "expo", "whatsapp", "cold-call", "marketplace"] as const;

export interface AutomationWorkflowInput {
  name: string;
  source: (typeof automationLeadSources)[number];
  assigneeId: string;
  enabled: boolean;
}

export interface AutomationWorkflow extends AutomationWorkflowInput {
  id: string;
  assigneeName: string;
  updatedAt: ISODate;
}

export interface AutomationRun {
  id: string;
  workflowName: string;
  leadId: string;
  status: "completed" | "failed";
  detail: string;
  createdAt: ISODate;
}

export type TransporterAnswer = { question: string; value: string; files: string[] };
export interface TransporterReceipt {
  id: string;
  submittedAt: string;
  answers: TransporterAnswer[];
  reference: string;
  carrier: string;
  supplier: string;
  receivedDate: string;
  vehicle: string;
  reported: "Received" | "Not received" | "Needs review";
  review: "Received" | "Not received" | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}
export interface TransporterInbox {
  sync: "Disconnected" | "Connecting" | "Connected" | "Failed";
  lastSync: string | null;
  receipts: TransporterReceipt[];
  total: number;
}

export type OptionGroup =
  | "quoteCurrency"
  | "managedRole"
  | "dealStage"
  | "recordKind"
  | "timelineType"
  | "returnFilter"
  | "courier"
  | "campaignChannel"
  | "campaignGoal"
  | "batchAlert"
  | "linkedStage"
  | "directoryDate"
  | "activityType"
  | "activityCall"
  | "supportChannels"
  | "chemicalForms"
  | "legacyForms"
  | "warehouse"
  | `quality-${QualityRecordKind}`
  | `returnStock-${ProductReturnKind}`
  | `returnCredit-${ProductReturnKind}`
  | "ownership"
  | "contactSort"
  | "contactCreatorFallback"
  | "contactOptional"
  | "contactDefaultType"
  | "orderStatus"
  | "activityDate"
  | "activityKind"
  | "activityScope"
  | "approvalStatus"
  | "callDirection"
  | "callDirectionFilter"
  | "callOutcomeLabels"
  | "consent"
  | "currency"
  | "customerStatus"
  | "customerTypes"
  | "dealFormStages"
  | "dealSort"
  | "dealTypeLabels"
  | "documentCategories"
  | "exportFormat"
  | "financeMethod"
  | "forecastPeriod"
  | "industry"
  | "invoiceStatus"
  | "leadSourceLabels"
  | "leadStatuses"
  | "meetingDate"
  | "meetingOutcomes"
  | "orderCatalogues"
  | "orderMethod"
  | "orderSort"
  | "paymentStatus"
  | "productRanking"
  | "productSort"
  | "purchaseStatus"
  | "returnKind"
  | "salutation"
  | "supplierFilter"
  | "supplierStatus"
  | "supportPriorities"
  | "supportStatuses"
  | "taskDue"
  | "taskPriorities"
  | "taskStatuses"
  | "taskTypes"
  | "warehouseFilter";

export type WorkspaceOptions = Record<OptionGroup, { value: string; label: string }[]>;

/** Workspace permissions are independent of the role shown in reports. */
export function hasAdminAccess(role: string | null | undefined): boolean {
  return role === "admin" || role === "sales";
}
