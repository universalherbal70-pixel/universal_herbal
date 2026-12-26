import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  Activity,
  AuthResponse,
  CategorySales,
  ChartPoint,
  Customer,
  CustomerStatus,
  CustomerType,
  InventoryMovement,
  Kpi,
  Lead,
  LeadStage,
  MonthlyTarget,
  Notification,
  NotificationPreferences,
  Order,
  OrderStatus,
  Paginated,
  Payment,
  Product,
  RegionSales,
  SessionUser,
  User,
  WorkspaceCharts,
  WorkspaceSettings,
} from "@herbal/types";

/**
 * On a physical device `localhost` points at the device itself, not the machine
 * running Docker. Set EXPO_PUBLIC_API_URL to a LAN address the phone can reach,
 * for example: `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api npx expo start`.
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api";

/** Dedicated auth-storage key. CRM records are never persisted locally. */
export const ACCESS_TOKEN_KEY = "universal-herbal-mobile:access-token";

export interface DashboardSummary {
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
}

export interface DashboardInsights {
  summary: DashboardSummary;
  kpis: Kpi[];
  revenue: ChartPoint[];
  categories: CategorySales[];
  regions: RegionSales[];
  activity: Activity[];
  weeklyRevenue: ChartPoint[];
  monthlyTargets: MonthlyTarget[];
  customerGrowth: ChartPoint[];
  team: User[];
  now: string;
  recentOrders: Order[];
  lowStock: Product[];
  topProducts: Product[];
  pipeline: Array<{ stage: LeadStage; count: number; value: number }>;
}

export interface WorkspaceSnapshot {
  customers: Customer[];
  leads: Lead[];
  orders: Order[];
  products: Product[];
  movements: InventoryMovement[];
  dashboard: DashboardInsights;
  charts: WorkspaceCharts;
  settings: WorkspaceSettings;
}

export interface NewCustomerInput {
  name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  type: CustomerType;
  status?: CustomerStatus;
  company?: string;
  line1?: string;
  postalCode?: string;
  country?: string;
  tags?: string[];
  notes?: string;
}

export interface RestockInput {
  productId: string;
  quantity: number;
  warehouse: string;
  reference: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const getAccessToken = () => AsyncStorage.getItem(ACCESS_TOKEN_KEY);
export const setAccessToken = (token: string) => AsyncStorage.setItem(ACCESS_TOKEN_KEY, token);
export const clearAccessToken = () => AsyncStorage.removeItem(ACCESS_TOKEN_KEY);

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Login and signup are the only unauthenticated endpoints. */
  authenticated?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, authenticated = true } = options;
  const headers: Record<string, string> = { Accept: "application/json" };

  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (authenticated) {
    const token = await getAccessToken();
    if (!token) throw new ApiError("Your session has expired. Please sign in again.", 401);
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError("Cannot reach the API. Check the API URL and your connection.");
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const rawMessage =
      typeof payload === "object" && payload !== null && "message" in payload
        ? (payload as { message: unknown }).message
        : undefined;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : typeof rawMessage === "string" && rawMessage.length > 0
        ? rawMessage
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

/** The API paginates at 100 rows; walk the pages so the mobile app sees everything. */
async function listAll<T>(resource: string): Promise<T[]> {
  const first = await request<Paginated<T>>(`${resource}?page=1&pageSize=100`);
  const totalPages = Math.max(1, Math.ceil(first.total / Math.max(1, first.pageSize)));
  if (totalPages === 1) return first.data;

  const remaining = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      request<Paginated<T>>(`${resource}?page=${index + 2}&pageSize=100`),
    ),
  );
  return [...first.data, ...remaining.flatMap((page) => page.data)];
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: { email, password },
      authenticated: false,
    }),

  signup: (name: string, email: string, password: string) =>
    request<AuthResponse>("/auth/signup", {
      method: "POST",
      body: { name, email, password },
      authenticated: false,
    }),

  me: () => request<SessionUser>("/auth/me"),

  dashboard: () => request<DashboardInsights>("/insights/dashboard"),
  charts: () => request<WorkspaceCharts>("/insights/metrics"),
  settings: () => request<WorkspaceSettings>("/insights/settings"),
  updateSettings: (patch: Partial<WorkspaceSettings>) =>
    request<WorkspaceSettings>("/insights/settings", { method: "PUT", body: patch }),

  notificationPreferences: () =>
    request<NotificationPreferences>("/notifications/preferences"),
  updateNotificationPreferences: (patch: Partial<NotificationPreferences>) =>
    request<NotificationPreferences>("/notifications/preferences", {
      method: "PUT",
      body: patch,
    }),
  notifications: (page = 1) =>
    request<Paginated<Notification>>(`/notifications?page=${page}&pageSize=30`),
  unreadNotificationCount: () => request<{ count: number }>("/notifications/unread-count"),
  markNotificationRead: (id: string) =>
    request<{ id: string; read: true }>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: "PATCH",
    }),
  markAllNotificationsRead: () =>
    request<{ updated: number }>("/notifications/read-all", { method: "PATCH" }),
  deleteNotification: (id: string) =>
    request<{ id: string; deleted: true }>(`/notifications/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  setMetric: (key: keyof WorkspaceCharts, points: WorkspaceCharts[keyof WorkspaceCharts]) =>
    request<WorkspaceCharts>(`/insights/metrics/${encodeURIComponent(key)}`, {
      method: "PUT",
      body: { points },
    }),
  deleteMetric: (key: keyof WorkspaceCharts) =>
    request<WorkspaceCharts>(`/insights/metrics/${encodeURIComponent(key)}`, { method: "DELETE" }),

  customers: () => listAll<Customer>("/customers"),
  leads: () => listAll<Lead>("/leads"),
  orders: () => listAll<Order>("/orders"),
  products: () => listAll<Product>("/products"),
  movements: () => listAll<InventoryMovement>("/inventory/movements"),

  createCustomer: (input: NewCustomerInput) =>
    request<Customer>("/customers", { method: "POST", body: input }),
  updateLead: (id: string, patch: { stage: LeadStage; probability?: number }) =>
    request<Lead>(`/leads/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }),
  updateOrderStatus: (id: string, status: OrderStatus, courierPartner?: string) =>
    status === "shipped" ? request<Order>(`/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: { status, courierPartner } }) :
    request<Order>(`/orders/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: { status },
    }),
  paymentForOrder: (orderId: string) =>
    request<Payment | null>(`/payments/order/${encodeURIComponent(orderId)}`),
  pay: (paymentId: string) =>
    request<Payment>(`/payments/${encodeURIComponent(paymentId)}/pay`, { method: "PATCH" }),
  restock: (input: RestockInput) =>
    request<InventoryMovement>("/inventory/restock", { method: "POST", body: input }),
};

export async function fetchWorkspace(): Promise<WorkspaceSnapshot> {
  const [customers, leads, orders, products, movements, dashboard, charts, settings] =
    await Promise.all([
      api.customers(),
      api.leads(),
      api.orders(),
      api.products(),
      api.movements(),
      api.dashboard(),
      api.charts(),
      api.settings(),
    ]);

  return { customers, leads, orders, products, movements, dashboard, charts, settings };
}
