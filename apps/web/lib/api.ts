import type { AgentResult, AssistantMessage, AssistantMode, CrmAgent } from "./crm-agents";
import type {
  Activity,
  AutomationRun,
  AutomationWorkflow,
  AutomationWorkflowInput,
  TransporterInbox,
  WarehouseArrival,
  TransporterReceipt,
  BusinessAccount,
  BusinessAccountInput,
  CategorySales,
  CampaignOverviewData,
  ChartPoint,
  Customer,
  CrmDocument,
  CrmTask,
  SaveTaskInput,
  TaskRecordKind,
  TaskStatus,
  TaskType,
  ExportFormat,
  ExportJobRecord,
  ExportResource,
  ForecastPeriod,
  DealForecast,
  ForecastTarget,
  ImportJobRecord,
  ImportResource,
  InsightsSummary,
  InventoryMovement,
  InvoiceInput,
  FinanceCreditInput,
  FinanceDocument,
  FinanceDraft,
  FinanceKind,
  FinanceOverview,
  FinancePaymentInput,
  SavedInvoice,
  SampleRequest,
  SampleRequestInput,
  JobWorkDispatch,
  JobWorkDispatchInput,
  Vendor,
  SupplierDirectoryEntry,
  VendorInput,
  GoodsReceipt,
  GoodsReceiptInput,
  PurchaseOrder,
  PurchaseOrderDraft,
  PurchasingRecord,
  PurchasingRecordInput,
  QualityRecord,
  QualityRecordInput,
  BatchDetailsInput,
  BatchIdentity,
  BatchOverview,
  Kpi,
  Lead,
  LeadStage,
  LoginLogEntry,
  BulkMailCampaign,
  BulkMailDraft,
  BulkMailRecipient,
  MailChanges,
  MailMessage,
  MailSignature,
  SaveMailSignatureInput,
  MailTrackingSummary,
  SaveMailInput,
  MetricKey,
  Notification,
  NotificationPreferences,
  Order,
  OrderStatus,
  Paginated,
  Payment,
  Product,
  ProductReturn,
  ProductReturnInput,
  ProductReturnOptions,
  QuoteDetails,
  QuoteDraft,
  QuoteOverviewData,
  RegionSales,
  ActivityFeed,
  SalesActivityEntry,
  SalesActivityInput,
  MeetingComment,
  SaveMeetingInput,
  SaveCallInput,
  SalesRepPerformance,
  SessionUser,
  SupportCase,
  SupportCaseDetail,
  SupportCaseInput,
  SupportSolution,
  SupportSolutionInput,
  StockItem,
  User,
  WorkspaceOptions,
  WorkspaceCharts,
  WorkspaceSettings,
} from "@herbal/types";

export type { MetricKey, MonthlyTarget, WorkspaceCharts, WorkspaceSettings } from "@herbal/types";
import type { AddCustomerInput, AddLeadInput, AddOrderInput } from "./crm-store-types";

function messageFrom(payload: unknown, fallback: string) {
  if (typeof payload === "string" && payload) return payload;
  if (payload && typeof payload === "object") {
    const message = (payload as { message?: unknown }).message;
    if (Array.isArray(message) && message.length) return message.map(String).join(" · ");
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

async function parse<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(fallback);
  }
}

// Only a routing key is stored here. Credentials stay in path-scoped HttpOnly cookies.
const slotKey = "uh.workspace.slot";
function selectSlot(slot: string | undefined, remember: boolean) {
  if (!slot || !/^[a-f0-9]{32}$/.test(slot)) throw new Error("Invalid session response.");
  sessionStorage.setItem(slotKey, slot);
  if (remember) localStorage.setItem(slotKey, slot);
}

export function workspaceApi() {
  if (typeof window === "undefined") return "/api";
  let slot = sessionStorage.getItem(slotKey);
  if (slot === null) {
    slot = localStorage.getItem(slotKey);
    if (slot) sessionStorage.setItem(slotKey, slot);
  }
  return slot && /^[a-f0-9]{32}$/.test(slot) ? "/api/t/" + slot : "/api";
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const next = `${window.location.pathname}${window.location.search}`;
  if (next.startsWith("/login")) return;
  const loginUrl = new URL("/login", window.location.origin);
  loginUrl.searchParams.set("next", next);
  window.location.assign(loginUrl);
}

// Keep retries on the original tab's route. Never replay a write.
async function fetchApi(url: string, init: RequestInit = {}) {
  const retryable = (init.method ?? "GET").toUpperCase() === "GET";
  for (let attempt = 0; ; attempt++) {
    init.signal?.throwIfAborted();
    try {
      const response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
      if (!retryable || attempt || ![502, 503, 504].includes(response.status)) return response;
      await response.body?.cancel();
    } catch (error) {
      init.signal?.throwIfAborted();
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (!retryable || attempt) {
        throw new Error("Cannot reach the CRM API. Check that the API server is running.", { cause: error });
      }
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (!headers.has("accept")) headers.set("accept", "application/json");
  const route = path.replace(/^\/+/, "");
  const response = await fetchApi(workspaceApi() + "/crm/" + route, { ...init, headers });
  if (response.status === 401) {
    redirectToLogin();
    throw new Error("Your session expired — sign in again.");
  }
  if (!response.ok) {
    const fallback = `Request to ${route.split("?")[0]} failed (${response.status}).`;
    const payload = await parse<unknown>(response, fallback);
    throw new Error(messageFrom(payload, fallback));
  }
  return parse<T>(response, "Invalid response from " + route.split("?")[0] + ".");
}

function get<T>(path: string) {
  return request<T>(path, { method: "GET" });
}

function send<T>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown) {
  return request<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/* ------------------------------- Auth -------------------------------- */

export async function getSession(): Promise<SessionUser | null> {
  const response = await fetchApi(workspaceApi() + "/auth/session");
  if (response.status === 401) return null;
  if (!response.ok) {
    const payload = await parse<unknown>(response, "Unable to load your session.");
    throw new Error(messageFrom(payload, "Unable to load your session."));
  }
  const data = await parse<{ user?: SessionUser } & SessionUser>(response, "Invalid session response.");
  return data.user ?? data;
}

export async function loginWithApi(email: string, password: string, remember: boolean, admin = false) {
  let response: Response;
  try {
    response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, remember, admin }),
    });
  } catch {
    throw new Error("Cannot reach the CRM API. Check that the API server is running.");
  }

  const payload = await parse<{ user?: SessionUser; slot?: string; message?: unknown }>(
    response,
    "Invalid sign-in response.",
  );
  if (!response.ok) throw new Error(messageFrom(payload, "Email or password is incorrect."));
  if (!payload.user) throw new Error("The API did not return a user.");
  selectSlot(payload.slot, remember);
  return payload.user;
}

export async function signupWithApi(name: string, email: string, password: string) {
  let response: Response;
  try {
    response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
  } catch {
    throw new Error("Cannot reach the CRM API. Check that the API server is running.");
  }

  const payload = await parse<{ pending?: boolean; message?: unknown }>(response, "Invalid sign-up response.");
  if (!response.ok || !payload.pending) throw new Error(messageFrom(payload, "Could not submit your request."));
}

export async function logoutWithApi() {
  const response = await fetch(workspaceApi() + "/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Sign out failed.");
  if (localStorage.getItem(slotKey) === sessionStorage.getItem(slotKey)) localStorage.removeItem(slotKey);
}

export type AccountRequest = { id: string; email: string; name: string; createdAt: string };
export const listAccountRequests = () => get<AccountRequest[]>("users/requests/pending");
export const approveAccountRequest = (id: string, role: string) =>
  send<{ id: string }>("POST", "users/requests/" + encodeURIComponent(id) + "/approve", { role });
export const declineAccountRequest = (id: string) =>
  send<{ id: string }>("DELETE", "users/requests/" + encodeURIComponent(id));

export const createManagedAccount = (input: { name: string; email: string; password: string; role: import("@herbal/types").ManagedRole }) =>
  send<User>("POST", "users", input);

export const renameManagedAccount = (id: string, name: string) =>
  send<User>("PATCH", "users/" + encodeURIComponent(id), { name });
export const deleteManagedAccount = (id: string) =>
  send<{ id: string }>("DELETE", "users/" + encodeURIComponent(id));

export const listManagedAccounts = () => get<User[]>("users");

export const listLoginLogs = (limit = 50) =>
  get<{ data: LoginLogEntry[]; total: number }>(`auth/logins?limit=${limit}`);

/* ----------------------------- Collections --------------------------- */

export async function listCustomers() {
  // Older API builds may still return anonymous order references.
  type CustomerRow = Customer | { id: string; status: "archived" };
  const { data } = await listAll<CustomerRow>("customers");
  return { data: data.filter((row): row is Customer => row.status !== "archived") };
}
export const listCompanies = () => get<import("@herbal/types").CompanyDirectoryEntry[]>("customers/companies");
export const listBusinessAccounts = () => listAll<BusinessAccount>("accounts");
export const getBusinessAccount = (id: string) => get<BusinessAccount>(`accounts/${encodeURIComponent(id)}`);
export const createBusinessAccount = (input: BusinessAccountInput, existingDealId?: string, customerId?: string) => {
  const params = new URLSearchParams();
  if (existingDealId) params.set("existingDealId", existingDealId);
  if (customerId) params.set("customerId", customerId);
  return send<BusinessAccount & { linkedDeal?: Lead }>("POST", params.size ? "accounts?" + params : "accounts", input);
};
export const updateBusinessAccount = (id: string, patch: Partial<BusinessAccountInput>) =>
  send<BusinessAccount>("PATCH", `accounts/${encodeURIComponent(id)}`, patch);
export const deleteBusinessAccount = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `accounts/${encodeURIComponent(id)}`);
export const getCustomer = (id: string) => get<Customer>(`customers/${encodeURIComponent(id)}`);
export const createCustomer = (input: AddCustomerInput) => send<Customer>("POST", "customers", input);
export const updateCustomer = (id: string, patch: Partial<AddCustomerInput> & { linkCompanyId?: string; unlinkCompanyId?: string }) =>
  send<Customer>("PATCH", `customers/${encodeURIComponent(id)}`, patch);

export const updateCustomerCompany = (currentName: string, name: string | null) =>
  send<{ ids: string[]; name: string | null }>("PATCH", "customers/company", { currentName, name });

export const deleteCustomer = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `customers/${encodeURIComponent(id)}`);

export type SearchResources = { accounts: BusinessAccount; customers: Customer; orders: Order; products: Product; deals: Lead; leads: Lead };

export function searchRecords<K extends keyof SearchResources>(resource: K, filters: string, signal: AbortSignal) {
  return listAll<SearchResources[K]>(resource, filters, signal);
}

async function listAll<T extends { id: string }>(resource: string, filters = "", signal?: AbortSignal) {
  const pageSize = 100;
  const params = new URLSearchParams(filters);
  params.delete("page");
  params.set("pageSize", String(pageSize));
  const fetchPage = (page: number) => request<Paginated<T>>(
    resource + "?" + params + "&page=" + page, { signal },
  );
  const first = await fetchPage(1);
  const records = new Map(first.data.map((record) => [record.id, record]));
  const pages = Math.ceil(first.total / first.pageSize);

  for (let page = 2; page <= pages; page += 1) {
    const { data } = await fetchPage(page);
    for (const record of data) records.set(record.id, record);
  }

  return { data: [...records.values()] };
}
export const listForecastTargets = (period: ForecastPeriod, periodStart: string) =>
  get<ForecastTarget[]>(`leads/forecast-targets?${new URLSearchParams({ period, periodStart })}`);

export const getDealForecast = (period: ForecastPeriod, periodStart: string, ownerId: string, search: string) =>
  get<DealForecast>(`deals/forecast?${new URLSearchParams({ period, periodStart, ownerId, search })}`);

export const saveForecastTarget = (period: ForecastPeriod, periodStart: string, target: ForecastTarget) =>
  send<ForecastTarget>("PUT", "leads/forecast-targets", { period, periodStart, ...target });

export const listLeads = () => listAll<Lead>("leads");
export const convertLead = (id: string, input: {
  contact?: { existingId?: string; name: string; email: string; title: string };
  account?: { existingId?: string; name: string; industry: string; employees?: number; ownerId: string };
  deal?: { name: string; stage: string; value: number; expectedCloseAt: string };
}) => send<{ href: string }>("POST", `leads/${encodeURIComponent(id)}/convert`, input);
export const deleteDeal = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `deals/${encodeURIComponent(id)}`);
export const listDeals = () => listAll<Lead>("deals");
export const getDeal = (id: string) => get<Lead>(`deals/${encodeURIComponent(id)}`);
export const editDeal = (id: string, input: AddLeadInput) => send<Lead>("PATCH", `deals/${encodeURIComponent(id)}`, input);
export const createDeal = (input: AddLeadInput & { contactId?: string; companyId?: string; lineItems?: { productId: string; quantity: number }[] }) => send<Lead>("POST", "deals", input);
export const associateDeal = (id: string, source: "deal" | "lead", kind: "contact" | "company", recordId: string) =>
  send<Lead>("POST", `deals/${encodeURIComponent(id)}/associations`, { source, kind, recordId });
export const updateDealValue = (id: string, value: number, probability: number | null) =>
  send<Lead>("PATCH", `deals/${encodeURIComponent(id)}/value`, { value, probability });
export const moveDeal = (id: string, stage: Lead["stage"]) =>
  send<Lead>("PATCH", `deals/${encodeURIComponent(id)}/stage`, { stage });
export const addDealNote = (id: string, note: string) =>
  send<Lead>("POST", `deals/${encodeURIComponent(id)}/notes`, { note });
export const getLead = (id: string) => get<Lead>(`leads/${encodeURIComponent(id)}`);
export const getLeadInventoryStatus = (id: string, signal?: AbortSignal) =>
  request<import("@herbal/types").LeadStockStatus | null>(`leads/${encodeURIComponent(id)}/inventory`, { signal });
export const createLead = (input: AddLeadInput) =>
  send<Lead>("POST", "leads", {
    ...input,
    value: Math.round(input.value),
    probability: input.probability === null ? null : Math.round(input.probability),
  });
export const updateLead = (id: string, patch: Partial<Lead>) =>
  send<Lead>("PATCH", `leads/${encodeURIComponent(id)}`, patch);

export const deleteLead = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `leads/${encodeURIComponent(id)}`);

export const getWorkspaceOptions = (signal: AbortSignal) =>
  request<WorkspaceOptions>("workspace-options", { signal });

export async function searchWorkspace(search: string, signal: AbortSignal) {
  const params = new URLSearchParams({ search, pageSize: "14" });
  const results = await Promise.allSettled([
    request<Paginated<Customer | { id: string; status: "archived" }>>("customers?" + params, { signal }),
    request<Paginated<Order>>("orders?" + params, { signal }),
    request<Paginated<Product>>("products?" + params, { signal }),
    request<Paginated<BusinessAccount>>("accounts?" + params, { signal }),
    request<Paginated<Lead>>("deals?" + params, { signal }),
  ]);
  signal.throwIfAborted();
  if (results[0].status === "rejected" && results.every(result => result.status === "rejected")) {
    throw results[0].reason;
  }
  const [customers, orders, products, accounts, deals] = results;
  return {
    customers: customers.status === "fulfilled"
      ? customers.value.data.filter((row): row is Customer => row.status !== "archived") : [],
    orders: orders.status === "fulfilled" ? orders.value.data : [],
    products: products.status === "fulfilled" ? products.value.data.filter(row => row.status !== "archived") : [],
    accounts: accounts.status === "fulfilled" ? accounts.value.data : [],
    deals: deals.status === "fulfilled" ? deals.value.data : [],
  };
}

export const listOrders = () => listAll<Order>("orders");
export type BillingSchedule = { interval: string; nextBillingOn: string };
const subscriptionPath = (id: string) => "orders/" + encodeURIComponent(id) + "/subscription";
export const getSubscription = (id: string, signal: AbortSignal) =>
  request<{ schedule: BillingSchedule | null }>(subscriptionPath(id), { method: "GET", signal });
export const saveSubscription = (id: string, data: BillingSchedule) =>
  send<BillingSchedule>("POST", subscriptionPath(id), data);
export const cancelSubscription = (id: string) => send("DELETE", subscriptionPath(id));

export const getOrder = (id: string) => get<Order>(`orders/${encodeURIComponent(id)}`);
export const quoteOrder = (input: Pick<AddOrderInput, "items" | "discount">) =>
  send<Pick<Order, "subtotal" | "tax" | "shipping" | "discount" | "total">>("POST", "orders/quote", input);
export const createOrder = (input: AddOrderInput) =>
  send<Order>("POST", "orders", { ...input, channel: "web" });
export type OrderChanges = { addItems?: AddOrderInput["items"] } & Partial<Pick<Order, "status" | "paymentMethod" | "discount" | "expectedAt" | "note" | "courierPartner">>;

export const updateOrder = (id: string, patch: OrderChanges) =>
  send<Order>("PATCH", `orders/${encodeURIComponent(id)}`, patch);

export const deleteOrder = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `orders/${encodeURIComponent(id)}`);

export const updateOrderStatus = (id: string, status: OrderStatus) =>
  send<Order>("PATCH", `orders/${encodeURIComponent(id)}/status`, { status });

export const listProducts = () => listAll<Product>("products");

export const listInvoices = (signal?: AbortSignal) =>
  request<SavedInvoice[]>("inventory/invoices", { method: "GET", signal });

export const loadFinance = (signal?: AbortSignal) =>
  request<FinanceOverview>("finance", { method: "GET", signal });

export const approveFinancePurchaseOrder = (id: string) =>
  send<{ id: string; approvedAt: string }>("POST", `finance/purchase-orders/${encodeURIComponent(id)}/approve`);
export const revokeFinancePurchaseApproval = (id: string) =>
  send<{ id: string; approvedAt: null }>("DELETE", `finance/purchase-orders/${encodeURIComponent(id)}/approve`);

export const shipmentPath = (id: string) => `finance/purchase-orders/${encodeURIComponent(id)}/shipment`;
export const updateShipment = (id: string, action: "assign" | "dispatch" | "transit" | "track", body: FormData) =>
  request<{ orderId: string }>(`${shipmentPath(id)}/${action}`, { method: "POST", body });

const goodsReceiptPath = (orderId: string) => `finance/purchase-orders/${encodeURIComponent(orderId)}/goods-receipts`;

export const listGoodsReceipts = (orderId: string, signal?: AbortSignal) =>
  request<GoodsReceipt[]>(goodsReceiptPath(orderId), { signal });

export const goodsReceiptPhotoUrl = (orderId: string, receiptId: string) =>
  `${workspaceApi()}/crm/${goodsReceiptPath(orderId)}/${encodeURIComponent(receiptId)}/photo`;
export const editGoodsReceipt = (orderId: string, receiptId: string, details: Omit<GoodsReceiptInput, "lines">) =>
  send<GoodsReceipt>("PATCH", `${goodsReceiptPath(orderId)}/${encodeURIComponent(receiptId)}`, details);
export const deleteGoodsReceipt = (orderId: string, receiptId: string) =>
  send<{ id: string }>("DELETE", `${goodsReceiptPath(orderId)}/${encodeURIComponent(receiptId)}`);

export function createGoodsReceipt(orderId: string, input: GoodsReceiptInput, photo: File) {
  const body = new FormData();
  body.set("payload", JSON.stringify(input));
  body.set("photo", photo);
  return request<{ id: string; receiptId: string }>(goodsReceiptPath(orderId), { method: "POST", body });
}

export const recordFinanceCredit = (id: string, input: FinanceCreditInput) =>
  send<FinanceCreditInput>("POST", `finance/documents/${encodeURIComponent(id)}/credit-notes`, input);

export const createFinanceDraft = (input: FinanceDraft & { kind: FinanceKind; orderId: string }) =>
  send<FinanceDocument>("POST", "finance/documents", input);

export const updateFinanceDraft = (id: string, input: FinanceDraft) =>
  send<FinanceDocument>("PATCH", `finance/documents/${encodeURIComponent(id)}`, input);

export const finalizeFinanceDocument = (id: string) =>
  send<FinanceDocument>("POST", `finance/documents/${encodeURIComponent(id)}/finalize`);

export const recordFinancePayment = (id: string, input: FinancePaymentInput) =>
  send<FinancePaymentInput>("POST", `finance/documents/${encodeURIComponent(id)}/payments`, input);

export const createInvoice = (input: InvoiceInput) =>
  send<SavedInvoice>("POST", "inventory/invoices", input);

export const listVendors = (signal?: AbortSignal) =>
  request<Vendor[]>("inventory/vendors", { method: "GET", signal });
export const listSupplierDirectory = (signal?: AbortSignal) =>
  request<SupplierDirectoryEntry[]>("inventory/supplier-directory", { signal });

export function saveSupplierProfile(input: VendorInput, uploads: { kind: string; file: File }[], id?: string) {
  const form = new FormData();
  form.set("profile", JSON.stringify(input));
  form.set("kinds", JSON.stringify(uploads.map(item => item.kind)));
  if (id) form.set("vendorId", id);
  for (const { file } of uploads) form.append("documents", file);
  return request<Vendor>("inventory/supplier-profile", { method: "POST", body: form });
}

export const createVendor = (input: VendorInput) =>
  send<Vendor>("POST", "inventory/vendors", input);
export const updateVendor = (id: string, input: VendorInput) =>
  send<Vendor>("PATCH", `inventory/vendors/${encodeURIComponent(id)}`, input);
export const deleteVendor = (id: string) =>
  send<{ id: string }>("DELETE", `inventory/vendors/${encodeURIComponent(id)}`);
export const changeSupplierCatalogueGroup = (group: "brand" | "principal", name: string, replacement?: string) =>
  send<{ count: number }>("PATCH", `inventory/supplier-catalogue-groups/${group}`, { name, replacement });

export const listPurchaseOrders = (signal?: AbortSignal) =>
  request<PurchaseOrder[]>("inventory/purchase-orders", { method: "GET", signal });

export const createPurchaseOrder = (draft: PurchaseOrderDraft) =>
  send<PurchaseOrder>("POST", "inventory/purchase-orders", draft);
export const createPurchaseOrderFromQuotation = (quotationId: string) =>
  send<PurchaseOrder>("POST", `inventory/purchase-orders/from-quotation/${encodeURIComponent(quotationId)}`);
export const updatePurchaseOrder = (id: string, draft: PurchaseOrderDraft) =>
  send<PurchaseOrder>("PATCH", `inventory/purchase-orders/${encodeURIComponent(id)}`, draft);
export const deletePurchaseOrder = (id: string) =>
  send<{ id: string }>("DELETE", `inventory/purchase-orders/${encodeURIComponent(id)}`);
export type NewProduct = Pick<Product,
  "name" | "chemicalName" | "casNumber" | "grade" | "lotNumber" | "sdsUrl" | "brand" | "principal" | "inciName" | "packaging" | "sku" | "category" | "form" | "price" | "cost" |
  "stock" | "reorderLevel" | "warehouse" | "status" | "description" | "benefits" | "unit"
>;

export const createProduct = (product: NewProduct) =>
  send<Product>("POST", "products", {
    name: product.name,
    chemicalName: product.chemicalName,
    casNumber: product.casNumber,
    grade: product.grade,
    lotNumber: product.lotNumber,
    sdsUrl: product.sdsUrl,
    sku: product.sku,
    category: product.category,
    form: product.form,
    price: Math.round(product.price),
    cost: Math.round(product.cost),
    stock: Math.round(product.stock),
    reorderLevel: Math.round(product.reorderLevel),
    warehouse: product.warehouse,
    status: product.status,
    description: product.description,
    benefits: product.benefits,
    unit: product.unit,
  });
type ClearableSpecification = "casNumber" | "grade" | "lotNumber" | "sdsUrl" | "inciName";
export type ProductPatch = Omit<Partial<Product>, ClearableSpecification> & {
  [Key in ClearableSpecification]?: string | null;
};

export const updateProduct = (id: string, patch: ProductPatch) =>
  send<Product>("PATCH", `products/${encodeURIComponent(id)}`, patch);

export const deleteProduct = (id: string) =>
  send<{ id: string; deleted: true } | { id: string; archived: true }>("DELETE", `products/${encodeURIComponent(id)}`);

export const listStockLevels = (signal?: AbortSignal) =>
  request<{ items: StockItem[] }>("inventory", { method: "GET", signal });
export interface ProductCategorySetting { id: string; label: string | null; archived: boolean }
export const listProductCategorySettings = (signal?: AbortSignal) =>
  request<ProductCategorySetting[]>("products/categories/settings", { signal });
export const createProductCategory = (label: string) =>
  send<ProductCategorySetting>("POST", "products/categories", { label });
export const renameProductCategory = (id: string, label: string) =>
  send<ProductCategorySetting>("PATCH", `products/categories/${encodeURIComponent(id)}`, { label });
export const archiveProductCategory = (id: string) =>
  send<ProductCategorySetting>("DELETE", `products/categories/${encodeURIComponent(id)}`);

export const listMovements = () => get<{ data: InventoryMovement[] }>("inventory/movements?pageSize=100");

export interface WarehouseTransferInput { productId: string; origin: string; destination: string; reference: string }
export interface WarehouseTransfer extends WarehouseTransferInput {
  id: string; productName: string; sku: string; quantity: number; createdAt: string; createdBy: string;
  voidedAt?: string | null;
}
export interface WarehouseConditionInput { location: string; requirement: string; notes?: string }
export interface WarehouseCondition extends Omit<WarehouseConditionInput, "notes"> {
  notes: string | null; updatedAt: string; updatedBy: string;
}
export const listWarehouseTransfers = (signal?: AbortSignal) =>
  request<WarehouseTransfer[]>("inventory/warehouse-transfers", { method: "GET", signal });
export const transferWarehouseStock = (input: WarehouseTransferInput) =>
  send<WarehouseTransfer>("POST", "inventory/warehouse-transfers", input);
export const listWarehouseConditions = (signal?: AbortSignal) =>
  request<WarehouseCondition[]>("inventory/warehouse-conditions", { method: "GET", signal });
export const saveWarehouseCondition = (input: WarehouseConditionInput) =>
  send<WarehouseCondition>("POST", "inventory/warehouse-conditions", input);
export const deleteWarehouseCondition = (location: string) =>
  send<{ location: string }>("DELETE", `inventory/warehouse-conditions/${encodeURIComponent(location)}`);
export const editWarehouseTransfer = (id: string, reference: string) =>
  send<WarehouseTransfer>("PATCH", `inventory/warehouse-transfers/${encodeURIComponent(id)}`, { reference });
export const voidWarehouseTransfer = (id: string) =>
  send<WarehouseTransfer>("DELETE", `inventory/warehouse-transfers/${encodeURIComponent(id)}`);

export interface WarehouseDirectoryEntry {
  scope: "warehouse" | "location";
  name: string;
  label: string;
  archived: boolean;
}
export const listWarehouseDirectory = (signal?: AbortSignal) =>
  request<WarehouseDirectoryEntry[]>("inventory/warehouse-directory", { signal });
export const createWarehouse = (label: string) =>
  send<WarehouseDirectoryEntry>("POST", "inventory/warehouse-directory", { label });
const warehouseEntryPath = (scope: WarehouseDirectoryEntry["scope"], name: string) =>
  `inventory/warehouse-directory/${scope}/${encodeURIComponent(name)}`;
export const renameWarehouseEntry = (scope: WarehouseDirectoryEntry["scope"], name: string, label: string) =>
  send<WarehouseDirectoryEntry>("PATCH", warehouseEntryPath(scope, name), { label });
export const archiveWarehouseEntry = (scope: WarehouseDirectoryEntry["scope"], name: string) =>
  send<WarehouseDirectoryEntry>("DELETE", warehouseEntryPath(scope, name));
export const listStockMovements = (page: number, type?: InventoryMovement["type"], signal?: AbortSignal, filters?: { search: string; warehouse: string }) => {
  const query = new URLSearchParams({ page: String(page) });
  if (type) query.set("type", type);
  if (filters?.search) query.set("search", filters.search);
  if (filters?.warehouse) query.set("warehouse", filters.warehouse);
  return request<Paginated<InventoryMovement>>(`inventory/movements?${query}`, { method: "GET", signal });
};
export const editStockMovement = (id: string, reference: string) =>
  send<{ id: string }>("PATCH", `inventory/movements/${encodeURIComponent(id)}`, { reference });
export const voidStockMovement = (id: string) =>
  send<{ id: string }>("DELETE", `inventory/movements/${encodeURIComponent(id)}`);
export interface StockChange {
  quantity: number;
  expectedQuantity: number;
  expectedWarehouse: string;
  reference: string;
}

export const setProductStock = (id: string, change: StockChange) =>
  send<{ stock: number; movement: InventoryMovement | null }>(
    "PATCH",
    `inventory/${encodeURIComponent(id)}/stock`,
    change,
  );

export const restockProduct = (
  productId: string,
  quantity: number,
  warehouse: string,
  reference: string,
) => send<InventoryMovement>("POST", "inventory/restock", { productId, quantity, warehouse, reference });

export const listPayments = () => listAll<Payment>("payments");
export const getPaymentForOrder = (orderId: string) =>
  get<Payment | null>(`payments/order/${encodeURIComponent(orderId)}`);
export const payPayment = (paymentId: string) =>
  send<Payment>("PATCH", `payments/${encodeURIComponent(paymentId)}/pay`);

/* ------------------------------ Insights ---------------------------- */

export interface PipelineStageSummary {
  stage: LeadStage;
  count: number;
  value: number;
}

export interface DashboardInsights extends WorkspaceCharts {
  summary: InsightsSummary;
  kpis: Kpi[];
  revenue: ChartPoint[];
  categories: CategorySales[];
  regions: RegionSales[];
  activity: Activity[];
  team: User[];
  topSalesReps: SalesRepPerformance[];
  now: string;
  recentOrders: Order[];
  lowStock: Product[];
  topProducts: Product[];
  pipeline: PipelineStageSummary[];
}

export const emptyCharts: WorkspaceCharts = {
  weeklyRevenue: [],
  monthlyTargets: [],
  customerGrowth: [],
};

export const emptySettings: WorkspaceSettings = {
  name: "",
  email: "",
  phone: "",
  businessName: "",
  gstin: "",
  address: "",
  currency: "INR",
  lowStockAlerts: false,
  weeklyDigest: false,
  orderNotifications: false,
};

export const emptyInsights: DashboardInsights = {
  summary: {
    revenue: 0,
    previousRevenue: 0,
    revenueDelta: 0,
    activeCustomers: 0,
    pipeline: 0,
    pipelineCount: 0,
    conversion: 0,
    openOrders: 0,
    lowStock: 0,
    outstanding: 0,
    ytdRevenue: 0,
    ytdPreviousRevenue: 0,
    ytdRevenueDelta: 0,
    averageOrderValue: 0,
    orderCount: 0,
    repeatCustomerRate: 0,
    repeatCustomerCount: 0,
    liveOrderValue: 0,
    liveOrderCount: 0,
  },
  kpis: [],
  revenue: [],
  categories: [],
  regions: [],
  activity: [],
  team: [],
  topSalesReps: [],
  now: "",
  recentOrders: [],
  lowStock: [],
  topProducts: [],
  pipeline: [],
  ...emptyCharts,
};

export const getDashboardInsights = () => get<DashboardInsights>("insights/dashboard");
export const getActivityFeed = () => get<ActivityFeed>("insights/all-activities");
export const getSalesActivity = (history = false) => get<{ entries: SalesActivityEntry[]; now: string }>(`insights/sales-activity${history ? "?history=true" : ""}`);
export const deleteActivity = (id: string) =>
  send<{ id: string }>("DELETE", "insights/sales-activity/" + encodeURIComponent(id));
export const deleteTask = (id: string) =>
  send<{ id: string }>("DELETE", "tasks/" + encodeURIComponent(id));
export const editActivity = (id: string, kind: "note" | "task" | "email", title: string, detail: string) =>
  send<{ id: string }>("PUT", `insights/sales-activity/${encodeURIComponent(id)}`, { kind, title, detail });
export const logSalesActivity = (input: SalesActivityInput) =>
  send<SalesActivityEntry>("POST", "insights/sales-activity", input);
export const getWeeklyRevenue = () => get<ChartPoint[]>("insights/charts/weekly");
export const getWorkspaceSettings = () => get<WorkspaceSettings>("insights/settings");
export const updateWorkspaceSettings = (patch: Partial<WorkspaceSettings>) =>
  send<WorkspaceSettings>("PUT", "insights/settings", patch);
export const getMetrics = () => get<WorkspaceCharts>("insights/metrics");

export function updateMetric(key: MetricKey, points: WorkspaceCharts[MetricKey]) {
  return send<{ key: MetricKey; points: WorkspaceCharts[MetricKey]; updatedAt: string }>(
    "PUT",
    `insights/metrics/${encodeURIComponent(key)}`,
    { points },
  );
}

export function deleteMetric(key: MetricKey) {
  return send<{ ok: true }>("DELETE", `insights/metrics/${encodeURIComponent(key)}`);
}

/* ---------------------------- Notifications ------------------------- */

type NotificationQuery = {
  page?: number;
  pageSize?: number;
  unread?: boolean;
  type?: string;
};

function query(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const listNotifications = (options: NotificationQuery = {}, signal?: AbortSignal) =>
  request<Paginated<Notification>>(`notifications${query(options)}`, { signal });

export const getUnreadNotificationCount = () =>
  get<{ count: number }>("notifications/unread-count");

export const getNotificationPreferences = () =>
  get<NotificationPreferences>("notifications/preferences");

export const updateNotificationPreferences = (patch: Partial<NotificationPreferences>) =>
  send<NotificationPreferences>("PUT", "notifications/preferences", patch);

export const notificationsChanged = "crm:notifications-changed";

async function changeNotifications<T>(request: Promise<T>) {
  const result = await request;
  window.dispatchEvent(new Event(notificationsChanged));
  return result;
}

export const markNotificationRead = (id: string) =>
  changeNotifications(send<{ id: string; read: true }>("PATCH", `notifications/${encodeURIComponent(id)}/read`));

export const markAllNotificationsRead = () =>
  changeNotifications(send<{ updated: number }>("PATCH", "notifications/read-all"));

export const deleteNotification = (id: string) =>
  changeNotifications(send<{ id: string; deleted: true }>("DELETE", `notifications/${encodeURIComponent(id)}`));

export const addSampleNotifications = () =>
  changeNotifications(send<{ count: number }>("POST", "notifications/samples"));

export async function createCustomerReminder(input: { customerId: string; message: string; remindAt?: string }) {
  const request = send<{ status: "delivered" } | { status: "scheduled"; remindAt: string }>(
    "POST",
    "notifications/customer-reminders",
    input,
  );
  return input.remindAt ? request : changeNotifications(request);
}

export const createNotification = (input: {
  title: string;
  body: string;
  type?: string;
  href?: string;
  data?: Record<string, unknown>;
}) => send<{ jobId: string; status: "queued" }>("POST", "notifications", input);

/* -------------------------- Imports & exports ------------------------ */

export function createImport(resource: ImportResource, file: File) {
  const form = new FormData();
  form.append("resource", resource);
  form.append("file", file);
  return request<ImportJobRecord>("data/imports", { method: "POST", body: form });
}

export const listImports = (options: { page?: number; pageSize?: number } = {}) =>
  get<Paginated<ImportJobRecord>>(`data/imports${query(options)}`);

export const getImportJob = (id: string) =>
  get<ImportJobRecord>(`data/imports/${encodeURIComponent(id)}`);

export const removeImportJob = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `data/imports/${encodeURIComponent(id)}`);

export function createExport(resource: ExportResource, format: ExportFormat) {
  return send<ExportJobRecord>("POST", "data/exports", { resource, format });
}

export const listExports = (options: { page?: number; pageSize?: number } = {}) =>
  get<Paginated<ExportJobRecord>>(`data/exports${query(options)}`);

export const getExportJob = (id: string) =>
  get<ExportJobRecord>(`data/exports/${encodeURIComponent(id)}`);

export const removeExportJob = (id: string) =>
  send<{ id: string; deleted: true }>("DELETE", `data/exports/${encodeURIComponent(id)}`);

async function downloadFile(path: string, fallbackName: string) {
  let response: Response;
  try {
    response = await fetch(`${workspaceApi()}/crm/${path.replace(/^\/+/, "")}`, {
      cache: "no-store",
    });
  } catch {
    throw new Error("Cannot reach the CRM API. Check that the API server is running.");
  }

  if (response.status === 401) {
    redirectToLogin();
    throw new Error("Your session expired — sign in again.");
  }
  if (!response.ok) {
    const payload = await parse<unknown>(response, "The download could not be completed.");
    throw new Error(messageFrom(payload, `Download failed (${response.status}).`));
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1]?.trim() || fallbackName;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return fileName;
}

export function downloadExport(id: string, fallbackName: string) {
  return downloadFile(`data/exports/${encodeURIComponent(id)}/download`, fallbackName);
}


export const runCrmAgent = (agent: CrmAgent) => send<AgentResult>("POST", "agents", { agent });

export const askCrmAssistant = (message: string, history: AssistantMessage[], mode: AssistantMode = "crm") =>
  send<{ reply: string; source: "gemini" | "rules" }>("POST", "assistant", { message, history, mode });

export const listDocuments = (query: URLSearchParams) => get<Paginated<CrmDocument>>(`documents?${query}`);

export const documentFileUrl = (id: string, preview = false) =>
  `${workspaceApi()}/crm/documents/${encodeURIComponent(id)}/file${preview ? "?preview=true" : ""}`;

export const updateDocument = (id: string, changes: Record<string, string>) =>
  send<CrmDocument>("PATCH", `documents/${encodeURIComponent(id)}`, changes);

export const deleteDocument = (id: string) => send<void>("DELETE", `documents/${encodeURIComponent(id)}`);

export function uploadDocument(form: FormData, onProgress: (percent: number) => void) {
  return new Promise<CrmDocument>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", workspaceApi() + "/crm/documents");
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      if (request.status === 401) redirectToLogin();
      if (request.status >= 200 && request.status < 300 && request.response) resolve(request.response as CrmDocument);
      else reject(new Error(messageFrom(request.response, "Could not upload the document.")));
    };
    request.onerror = () => reject(new Error("Could not reach the CRM to upload the document."));
    request.send(form);
  });
}

export const listTasks = (record?: { kind: TaskRecordKind; id: string }) =>
  get<CrmTask[]>(record ? `tasks?${new URLSearchParams({ recordKind: record.kind, recordId: record.id })}` : "tasks");

export const saveTask = (input: SaveTaskInput, id?: string) =>
  id ? send<CrmTask>("PUT", `tasks/${encodeURIComponent(id)}`, input) : send<CrmTask>("POST", "tasks", input);

export const changeTaskPriority = (id: string, priority: CrmTask["priority"]) =>
  send<CrmTask>("PATCH", "tasks/" + encodeURIComponent(id) + "/priority", { priority });

export const changeTaskType = (id: string, taskType: TaskType) =>
  send<CrmTask>("PATCH", "tasks/" + encodeURIComponent(id) + "/type", { taskType });

export const changeTaskStatus = (id: string, status: TaskStatus) =>
  send<CrmTask>("PATCH", `tasks/${encodeURIComponent(id)}/status`, { status });

export const listMeetings = () => get<SalesActivityEntry[]>("insights/meetings");

export const commentOnMeeting = (id: string, text: string) =>
  send<MeetingComment>("POST", "insights/meetings/" + encodeURIComponent(id) + "/comments", { text });

export const saveMeeting = (input: SaveMeetingInput, id?: string) =>
  id ? send<SalesActivityEntry>("PUT", `insights/meetings/${encodeURIComponent(id)}`, input)
    : send<SalesActivityEntry>("POST", "insights/meetings", input);

export const listCalls = () => get<SalesActivityEntry[]>("insights/calls");

export const saveCall = (input: SaveCallInput, id?: string) =>
  id ? send<SalesActivityEntry>("PUT", `insights/calls/${encodeURIComponent(id)}`, input)
    : send<SalesActivityEntry>("POST", "insights/calls", input);

export const listQuotes = (signal?: AbortSignal) =>
  request<QuoteOverviewData>("quotes", { method: "GET", signal });
export const getQuote = (id: string, signal?: AbortSignal) =>
  request<QuoteDetails>(`quotes/${encodeURIComponent(id)}`, { method: "GET", signal });
export const acceptQuote = (id: string) =>
  send<QuoteDetails>("PATCH", `quotes/${encodeURIComponent(id)}/accept`);
export const saveQuote = (draft: Omit<QuoteDraft, "createdAt">, editing = false) =>
  editing ? send<{ id: string }>("PATCH", `quotes/${encodeURIComponent(draft.id)}`, draft)
    : send<{ id: string }>("POST", "quotes", draft);
export const deleteQuote = (id: string) =>
  send<{ id: string }>("DELETE", `quotes/${encodeURIComponent(id)}`);

export const listCampaigns = (signal?: AbortSignal) =>
  request<CampaignOverviewData>("campaigns", { method: "GET", signal });

export const listMail = () => get<MailMessage[]>("mail");

export const saveMail = (input: SaveMailInput, id?: string) =>
  id ? send<MailMessage>("PUT", `mail/${encodeURIComponent(id)}`, input) : send<MailMessage>("POST", "mail", input);

export const changeMail = (changes: MailChanges) => send<MailMessage[]>("PATCH", "mail", changes);

export const listBulkMail = () => get<{ deliveryAvailable: boolean; deliveryIssue?: string; trackingAvailable: boolean; campaigns: BulkMailCampaign[] }>("mail/bulk");
export const bulkMailRecipients = () => get<BulkMailRecipient[]>("mail/bulk/recipients");
export const saveBulkMail = (input: BulkMailDraft, id?: string) =>
  id ? send<BulkMailCampaign>("PUT", `mail/bulk/${encodeURIComponent(id)}`, input)
    : send<BulkMailCampaign>("POST", "mail/bulk", input);
export const queueBulkMail = (id: string) => send<BulkMailCampaign>("POST", `mail/bulk/${encodeURIComponent(id)}/send`);

export const getMailTracking = () => get<MailTrackingSummary>("mail/tracking");

export const listMailSignatures = () => get<MailSignature[]>("mail/signatures");

export const saveMailSignature = (input: SaveMailSignatureInput, id?: string) =>
  id ? send<MailSignature>("PUT", `mail/signatures/${encodeURIComponent(id)}`, input)
    : send<MailSignature>("POST", "mail/signatures", input);

export const listTicketOrders = (signal?: AbortSignal) =>
  request<{ id: string; number: string; customer: { company: string | null; name: string } }[]>("support/eligible-orders", { method: "GET", signal });

export const listSupportCases = (signal?: AbortSignal) =>
  request<SupportCase[]>("support/cases", { method: "GET", signal });

export const createSupportCase = (input: SupportCaseInput & { status?: SupportCase["status"]; assigneeId?: string }) =>
  send<SupportCaseDetail>("POST", "support/cases", input);

export const getSupportCase = (id: string, signal?: AbortSignal) =>
  request<SupportCaseDetail>(`support/cases/${encodeURIComponent(id)}`, { method: "GET", signal });

export const listSupportAssignees = (signal?: AbortSignal) =>
  request<{ id: string; name: string }[]>("support/assignees", { method: "GET", signal });

export const updateSupportCase = (id: string, input: Partial<Pick<SupportCase, "status" | "assigneeId" | "satisfaction">>) =>
  send<SupportCaseDetail>("PATCH", `support/cases/${encodeURIComponent(id)}`, input);

export const addSupportReply = (id: string, body: string) =>
  send<SupportCaseDetail>("POST", `support/cases/${encodeURIComponent(id)}/replies`, { body });

export const listSupportSolutions = (signal?: AbortSignal) =>
  request<SupportSolution[]>("support/solutions", { method: "GET", signal });

export const saveSupportSolution = (input: SupportSolutionInput, id?: string) =>
  id ? send<SupportSolution>("PATCH", `support/solutions/${encodeURIComponent(id)}`, input)
    : send<SupportSolution>("POST", "support/solutions", input);

export const listProductReturns = (signal?: AbortSignal) =>
  request<ProductReturn[]>("inventory/returns", { method: "GET", signal });

export const getProductReturnOptions = (signal?: AbortSignal) =>
  request<ProductReturnOptions>("inventory/returns/options", { method: "GET", signal });

export function createProductReturn(input: ProductReturnInput, files: File[]) {
  const body = new FormData();
  body.set("data", JSON.stringify(input));
  for (const file of files) body.append("files", file);
  return request<ProductReturn>("inventory/returns", { method: "POST", body });
}

export const updateProductReturnStatus = (id: string, input: Pick<ProductReturn, "stockStatus" | "creditStatus">) =>
  send<ProductReturn>("PATCH", `inventory/returns/${encodeURIComponent(id)}/status`, input);
export const deleteProductReturn = (id: string) =>
  send<{ id: string }>("DELETE", `inventory/returns/${encodeURIComponent(id)}`);

export const productReturnAttachmentUrl = (id: string, attachmentId: string) =>
  `${workspaceApi()}/crm/inventory/returns/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`;

export const listJobWorkDispatches = (signal?: AbortSignal) =>
  request<JobWorkDispatch[]>("logistics/job-work", { method: "GET", signal });

export const createJobWorkDispatch = (input: JobWorkDispatchInput) =>
  send<JobWorkDispatch>("POST", "logistics/job-work", input);

export const receiveJobWorkDispatch = (id: string) =>
  send<JobWorkDispatch>("PATCH", `logistics/job-work/${encodeURIComponent(id)}/received`, {});

export const listSampleRequests = (signal?: AbortSignal) =>
  request<SampleRequest[]>("samples", { method: "GET", signal });

export const getSampleRequest = (id: string, signal?: AbortSignal) =>
  request<SampleRequest>(`samples/${encodeURIComponent(id)}`, { method: "GET", signal });

export const updateSampleProgress = (id: string, input: Pick<Partial<SampleRequestInput>, "trialStatus" | "conversionStatus"> & { courierPartner?: string }) =>
  send<SampleRequest>("PATCH", `samples/${encodeURIComponent(id)}/progress`, input);

export const listSampleAssignees = (signal?: AbortSignal) =>
  request<{ id: string; name: string; availableForNew: boolean }[]>("samples/assignees", { method: "GET", signal });

export const getSampleProducts = (id: string, signal?: AbortSignal) =>
  request<SampleRequest[]>("samples/" + encodeURIComponent(id) + "/products", { method: "GET", signal });

export const addSampleProducts = (id: string, items: (SampleRequestInput & { requestId: string })[]) =>
  send<SampleRequest[]>("POST", "samples/" + encodeURIComponent(id) + "/products", { items });

export const createSampleGroup = (items: (SampleRequestInput & { requestId: string })[], companyId?: string) =>
  send<SampleRequest[]>("POST", "samples/group", { items, companyId });

export const createSampleRequest = (input: SampleRequestInput & { requestId: string }) =>
  send<SampleRequest>("POST", "samples", input);

export type SampleDescription = Pick<SampleRequest, "discussion" | "samplingNotes" | "feedback" | "followUpNotes" | "followUpOn">;
export const updateSampleDescription = (id: string, input: Partial<SampleDescription>) =>
  send<SampleRequest>("PATCH", "samples/" + encodeURIComponent(id) + "/description", input);

export const updateSampleRequest = (id: string, input: Omit<SampleRequestInput, "trialStatus" | "conversionStatus" | "dispatchedOn"> & { dispatchedOn?: string | null }) =>
  send<SampleRequest>("PATCH", `samples/${encodeURIComponent(id)}`, input);

export const deleteSampleRequest = (id: string) =>
  send<{ id: string }>("DELETE", `samples/${encodeURIComponent(id)}`);

export const approveSampleRequest = (id: string) =>
  send<SampleRequest>("PATCH", `samples/${encodeURIComponent(id)}/approve`, {});

export const listPurchasingRecords = (signal?: AbortSignal) =>
  request<PurchasingRecord[]>("purchasing/records", { method: "GET", signal });

export const savePurchasingRecord = (input: PurchasingRecordInput, id?: string) =>
  id ? send<PurchasingRecord>("PATCH", `purchasing/records/${encodeURIComponent(id)}`, input)
    : send<PurchasingRecord>("POST", "purchasing/records", input);
export const deletePurchasingRecord = (id: string) =>
  send<{ id: string }>("DELETE", `purchasing/records/${encodeURIComponent(id)}`);
export const listQualityRecords = (signal?: AbortSignal) =>
  request<QualityRecord[]>("quality/records", { signal });
export const saveQualityRecord = (input: QualityRecordInput, id?: string) =>
  id ? send<QualityRecord>("PATCH", `quality/records/${encodeURIComponent(id)}`, input)
    : send<QualityRecord>("POST", "quality/records", input);
export const deleteQualityRecord = (id: string) =>
  send<{ id: string }>("DELETE", `quality/records/${encodeURIComponent(id)}`);
export const listBatchOverview = (signal?: AbortSignal) =>
  request<BatchOverview>("inventory/batches", { signal });
export const createBatch = (input: BatchIdentity & BatchDetailsInput) =>
  send<{ id: string }>("POST", "inventory/batches", input);
export const updateBatch = (id: string, input: BatchDetailsInput) =>
  send<{ id: string }>("PATCH", `inventory/batches/${encodeURIComponent(id)}`, input);
export const archiveBatch = (identity: BatchIdentity) =>
  send<BatchIdentity>("DELETE", "inventory/batches", identity);

export const listAutomationWorkflows = (signal?: AbortSignal) =>
  request<AutomationWorkflow[]>("automation/workflows", { method: "GET", signal });

export const saveAutomationWorkflow = (input: AutomationWorkflowInput, id?: string) =>
  id ? send<AutomationWorkflow>("PATCH", `automation/workflows/${encodeURIComponent(id)}`, input)
    : send<AutomationWorkflow>("POST", "automation/workflows", input);

export const listAutomationRuns = () => get<AutomationRun[]>("automation/runs");

export const listTransporterReceipts = (page: number, receipt: string, signal?: AbortSignal) =>
  request<TransporterInbox>(`transporter-receipts?${new URLSearchParams({ page: String(page), receipt })}`, { signal, cache: "no-store" });
export const reviewTransporterReceipt = (id: string, review: "Received" | "Not received") =>
  send<TransporterReceipt>("PATCH", `transporter-receipts/${encodeURIComponent(id)}`, { review });

export const connectTransporterForm = (deployment: string, key: string) =>
  send<{ connected: boolean }>("POST", "transporter-receipts/connect", { deployment, key });

export const listWarehouseArrivals = (signal?: AbortSignal) =>
  request<WarehouseArrival[]>("inventory/batches/arrivals", { signal, cache: "no-store" });
export const assignArrivalBatch = (id: string, data: { quantity: number; batchNumber: string; expiresOn: string | null; retestOn: string | null }) =>
  send<{ inspectionNumber: number }>("POST", "inventory/batches/arrivals/" + encodeURIComponent(id), data);
