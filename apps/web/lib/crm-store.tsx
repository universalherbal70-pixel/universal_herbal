"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type {
  Customer,
  InventoryMovement,
  Lead,
  MetricKey,
  Order,
  Product,
  SessionUser,
  WorkspaceCharts,
} from "@herbal/types";
import * as api from "./api";
import type {
  AddCustomerInput,
  AddLeadInput,
  AddOrderInput,
  WorkspaceSettings,
} from "./crm-store-types";
import { emptyCharts, emptyInsights, emptySettings, type DashboardInsights } from "./api";

export type { AddCustomerInput, AddLeadInput, AddOrderInput, WorkspaceSettings } from "./crm-store-types";

interface CrmState {
  customers: Customer[];
  leads: Lead[];
  orders: Order[];
  products: Product[];
  movements: InventoryMovement[];
  insights: DashboardInsights;
  settings: WorkspaceSettings;
  metrics: WorkspaceCharts;
}

interface CrmContextValue {
  state: CrmState;
  hydrated: boolean;
  user: SessionUser | null;
  error: string | null;
  refresh: () => Promise<void>;
  addCustomer: (input: AddCustomerInput) => Promise<void>;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>;
  addLead: (input: AddLeadInput) => Promise<void>;
  moveLead: (id: string, stage: Lead["stage"]) => Promise<void>;
  updateLead: (id: string, patch: Partial<Lead>) => Promise<void>;
  addOrder: (input: AddOrderInput) => Promise<void>;
  updateOrderStatus: (id: string, status: Order["status"]) => Promise<void>;
  markOrderPaid: (id: string) => Promise<void>;
  addProduct: (product: Product) => Promise<void>;
  updateProduct: (id: string, patch: Partial<Product>) => Promise<void>;
  restock: (productId: string, quantity: number, reference: string) => Promise<void>;
  updateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  saveMetric: (key: MetricKey, points: WorkspaceCharts[MetricKey]) => Promise<void>;
  deleteMetric: (key: MetricKey) => Promise<void>;
  reloadWorkspace: () => Promise<void>;
}

const initialState: CrmState = {
  customers: [],
  leads: [],
  orders: [],
  products: [],
  movements: [],
  insights: emptyInsights,
  settings: emptySettings,
  metrics: emptyCharts,
};

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function upsert<T extends { id: string }>(items: T[], item: T) {
  const exists = items.some((existing) => existing.id === item.id);
  return exists ? items.map((existing) => (existing.id === item.id ? item : existing)) : [item, ...items];
}

const CrmContext = createContext<CrmContextValue | null>(null);

export function CrmProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<CrmState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const booted = useRef(false);

  const loadWorkspace = useCallback(async () => {
    const [customers, leads, orders, products, movements, insights, settings, metrics] =
      await Promise.all([
        api.listCustomers(),
        api.listLeads(),
        api.listOrders(),
        api.listProducts(),
        api.listMovements(),
        api.getDashboardInsights(),
        api.getWorkspaceSettings(),
        api.getMetrics(),
      ]);

    setState((current) => ({
      ...current,
      customers: customers.data ?? [],
      leads: leads.data ?? [],
      orders: orders.data ?? [],
      products: products.data ?? [],
      movements: movements.data ?? [],
      insights,
      settings,
      metrics,
    }));
  }, []);

  const bootstrap = useCallback(async () => {
    setError(null);
    try {
      const session = await api.getSession();
      setUser(session);
      if (session) {
        await loadWorkspace();
      } else {
        // The session endpoint clears stale cookies; send the browser back to
        // the sign-in screen instead of leaving an empty protected page.
        router.replace("/login");
      }
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setHydrated(true);
    }
  }, [loadWorkspace, router]);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void bootstrap();
  }, [bootstrap]);

  /** Reports failures in the workspace banner without rejecting for UI actions. */
  const guard = useCallback(async (task: () => Promise<void>) => {
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, []);

  /** Reports failures and rethrows so callers can show inline feedback. */
  const run = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    setError(null);
    try {
      return await task();
    } catch (caught) {
      setError(messageOf(caught));
      throw caught;
    }
  }, []);

  const addCustomer = useCallback(
    (input: AddCustomerInput) =>
      guard(async () => {
        const customer = await api.createCustomer(input);
        setState((current) => ({ ...current, customers: upsert(current.customers, customer) }));
      }),
    [guard],
  );

  const updateCustomer = useCallback(
    (id: string, patch: Partial<Customer>) =>
      guard(async () => {
        const customer = await api.updateCustomer(id, patch);
        setState((current) => ({ ...current, customers: upsert(current.customers, customer) }));
      }),
    [guard],
  );

  const addLead = useCallback(
    (input: AddLeadInput) =>
      guard(async () => {
        const lead = await api.createLead(input);
        setState((current) => ({ ...current, leads: upsert(current.leads, lead) }));
      }),
    [guard],
  );

  const moveLead = useCallback(
    (id: string, stage: Lead["stage"]) =>
      guard(async () => {
        const lead = await api.updateLead(id, { stage });
        setState((current) => ({ ...current, leads: upsert(current.leads, lead) }));
      }),
    [guard],
  );

  const updateLead = useCallback(
    (id: string, patch: Partial<Lead>) =>
      guard(async () => {
        const lead = await api.updateLead(id, patch);
        setState((current) => ({ ...current, leads: upsert(current.leads, lead) }));
      }),
    [guard],
  );

  const addOrder = useCallback(
    (input: AddOrderInput) =>
      guard(async () => {
        const order = await api.createOrder(input);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
        await api.listProducts().then((products) => {
          setState((current) => ({ ...current, products: products.data ?? [] }));
        });
        await api.listMovements().then((movements) => {
          setState((current) => ({ ...current, movements: movements.data ?? [] }));
        });
        try {
          const customer = await api.getCustomer(input.customerId);
          setState((current) => ({ ...current, customers: upsert(current.customers, customer) }));
        } catch {
          /* The order still succeeded; ignore a stale customer lookup. */
        }
      }),
    [guard],
  );

  const updateOrderStatus = useCallback(
    (id: string, status: Order["status"]) =>
      guard(async () => {
        const order = await api.updateOrderStatus(id, status);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
      }),
    [guard],
  );

  const markOrderPaid = useCallback(
    (id: string) =>
      guard(async () => {
        const payment = await api.getPaymentForOrder(id);
        if (!payment) throw new Error("No payment record was found for this order.");
        await api.payPayment(payment.id);
        const order = await api.getOrder(id);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
      }),
    [guard],
  );

  const addProduct = useCallback(
    (product: Product) =>
      guard(async () => {
        const created = await api.createProduct(product);
        setState((current) => ({ ...current, products: upsert(current.products, created) }));
      }),
    [guard],
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Product>) =>
      guard(async () => {
        const product = await api.updateProduct(id, patch);
        setState((current) => ({ ...current, products: upsert(current.products, product) }));
      }),
    [guard],
  );

  const restock = useCallback(
    (productId: string, quantity: number, reference: string) =>
      guard(async () => {
        const product = state.products.find((item) => item.id === productId);
        if (!product) throw new Error("Product not found.");
        const movement = await api.restockProduct(productId, quantity, product.warehouse, reference);
        const updated = await api.getProduct(productId);
        setState((current) => ({
          ...current,
          products: upsert(current.products, updated),
          movements: [movement, ...current.movements],
        }));
      }),
    [guard, state.products],
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) =>
      run(async () => {
        const saved = await api.updateWorkspaceSettings(patch);
        setState((current) => ({ ...current, settings: saved }));
      }),
    [run],
  );

  const saveMetric = useCallback(
    (key: MetricKey, points: WorkspaceCharts[MetricKey]) =>
      run(async () => {
        const saved = await api.updateMetric(key, points);
        setState((current) => ({
          ...current,
          metrics: { ...current.metrics, [key]: saved.points } as WorkspaceCharts,
        }));
      }),
    [run],
  );

  const deleteMetric = useCallback(
    (key: MetricKey) =>
      run(async () => {
        await api.deleteMetric(key);
        setState((current) => ({
          ...current,
          metrics: { ...current.metrics, [key]: [] } as WorkspaceCharts,
        }));
      }),
    [run],
  );

  const reloadWorkspace = useCallback(
    () =>
      guard(async () => {
        await loadWorkspace();
      }),
    [guard, loadWorkspace],
  );

  const value = useMemo<CrmContextValue>(
    () => ({
      state,
      hydrated,
      user,
      error,
      refresh: bootstrap,
      addCustomer,
      updateCustomer,
      addLead,
      moveLead,
      updateLead,
      addOrder,
      updateOrderStatus,
      markOrderPaid,
      addProduct,
      updateProduct,
      restock,
      updateSettings,
      saveMetric,
      deleteMetric,
      reloadWorkspace,
    }),
    [
      addCustomer,
      addLead,
      addOrder,
      addProduct,
      bootstrap,
      deleteMetric,
      error,
      hydrated,
      markOrderPaid,
      moveLead,
      reloadWorkspace,
      restock,
      saveMetric,
      state,
      updateCustomer,
      updateLead,
      updateOrderStatus,
      updateProduct,
      updateSettings,
      user,
    ],
  );

  return (
    <CrmContext.Provider value={value}>
      {error ? (
        <div
          role="alert"
          className="sticky top-0 z-[60] flex flex-wrap items-center justify-between gap-3 border-b border-clay/20 bg-clay/10 px-4 py-2 text-[11.5px] font-medium text-clay sm:px-6"
        >
          <span>{error}</span>
          <span className="flex items-center gap-3">
            <button type="button" onClick={() => void bootstrap()} className="font-bold underline">
              Retry
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-bold"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </span>
        </div>
      ) : null}
      {children}
    </CrmContext.Provider>
  );
}

export function useCrm() {
  const context = useContext(CrmContext);
  if (!context) throw new Error("useCrm must be used inside CrmProvider");
  return context;
}
