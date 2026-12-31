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
  type Dispatch,
  type SetStateAction,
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
  OrderDraft,
  WorkspaceSettings,
} from "./crm-store-types";
import { emptyCharts, emptyInsights, emptySettings, type DashboardInsights } from "./api";

export type { AddCustomerInput, AddLeadInput, AddOrderInput, WorkspaceSettings } from "./crm-store-types";

interface CrmState {
  customers: Customer[];
  leads: Lead[];
  deals: Lead[];
  orders: Order[];
  products: Product[];
  movements: InventoryMovement[];
  insights: DashboardInsights;
  settings: WorkspaceSettings;
  metrics: WorkspaceCharts;
}

interface CrmContextValue {
  state: CrmState;
  orderDraft: OrderDraft | null;
  setOrderDraft: Dispatch<SetStateAction<OrderDraft | null>>;
  hydrated: boolean;
  user: SessionUser | null;
  error: string | null;
  refresh: () => Promise<void>;
  addCustomer: (input: AddCustomerInput) => Promise<Customer>;
  updateCustomer: (id: string, patch: Partial<AddCustomerInput> & { linkCompanyId?: string; unlinkCompanyId?: string }) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  updateCustomerCompany: (currentName: string, name: string | null) => Promise<void>;
  addLead: (input: AddLeadInput) => Promise<Lead>;
  moveLead: (id: string, stage: Lead["stage"]) => Promise<void>;
  updateLead: (id: string, patch: Partial<Lead>) => Promise<Lead>;
  deleteLead: (id: string) => Promise<void>;
  addOrder: (input: AddOrderInput) => Promise<Order>;
  editOrder: (id: string, patch: api.OrderChanges) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
  updateOrderStatus: (id: string, status: Order["status"]) => Promise<boolean>;
  markOrderPaid: (id: string) => Promise<boolean>;
  addProduct: (product: api.NewProduct) => Promise<void>;
  updateProduct: (id: string, patch: api.ProductPatch) => Promise<void>;
  deleteProduct: (id: string) => Promise<Awaited<ReturnType<typeof api.deleteProduct>>>;
  restock: (productId: string, quantity: number, reference: string) => Promise<void>;
  setStock: (productId: string, change: api.StockChange) => Promise<void>;
  updateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  saveMetric: (key: MetricKey, points: WorkspaceCharts[MetricKey]) => Promise<void>;
  deleteMetric: (key: MetricKey) => Promise<void>;
  reloadWorkspace: () => Promise<void>;
}

const initialState: CrmState = {
  customers: [],
  leads: [],
  deals: [],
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
  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const booted = useRef(false);

  const loadWorkspace = useCallback(async () => {
    const [customers, leads, deals, orders, products, movements, insights, settings, metrics] =
      await Promise.all([
        api.listCustomers(),
        api.listLeads(),
        api.listDeals(),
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
      deals: deals.data ?? [],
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
    if (booted.current || window.location.pathname === "/login") return;
    booted.current = true;
    void bootstrap();
  }, [bootstrap]);

  // Recheck the account when a workspace is restored from the browser's back/forward cache.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && window.location.pathname !== "/login") window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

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
      run(async () => {
        const customer = await api.createCustomer(input);
        setState((current) => ({ ...current, customers: upsert(current.customers, customer) }));
        // The API also writes a "New customer added" activity, so refresh the
        // workspace to bring the activity feed, insights and order lists in sync.
        await guard(loadWorkspace);
        return customer;
      }),
    [guard, loadWorkspace, run],
  );

  const updateCustomer = useCallback(
    (id: string, patch: Partial<AddCustomerInput> & { linkCompanyId?: string; unlinkCompanyId?: string }) =>
      run(async () => {
        const customer = await api.updateCustomer(id, patch);
        setState((current) => ({ ...current, customers: upsert(current.customers, customer) }));
        // Keep the activity feed, customer list and orders that reference this
        // customer in sync after an edit.
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
  );

  const updateCustomerCompany = useCallback(
    (currentName: string, name: string | null) =>
      run(async () => {
        const updated = await api.updateCustomerCompany(currentName, name);
        const ids = new Set(updated.ids);
        setState((current) => ({
          ...current,
          customers: current.customers.map((customer) =>
            ids.has(customer.id) ? { ...customer, company: updated.name ?? undefined } : customer,
          ),
        }));
      }),
    [run],
  );

  const deleteCustomer = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteCustomer(id);
        setState((current) => ({ ...current, customers: current.customers.filter((customer) => customer.id !== id) }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
  );

  const addLead = useCallback(
    (input: AddLeadInput) =>
      run(async () => {
        const lead = await api.createLead(input);
        setState((current) => ({ ...current, leads: upsert(current.leads, lead) }));
        return lead;
      }),
    [run],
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
      run(async () => {
        const lead = await api.updateLead(id, patch);
        setState((current) => ({ ...current, leads: upsert(current.leads, lead) }));
        if (patch.ownerId !== undefined) await guard(loadWorkspace);
        return lead;
      }),
    [guard, loadWorkspace, run],
  );

  const deleteLead = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteLead(id);
        setState((current) => ({ ...current, leads: current.leads.filter((lead) => lead.id !== id) }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
  );

  const addOrder = useCallback(
    (input: AddOrderInput) =>
      run(async () => {
        const order = await api.createOrder(input);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
        await guard(loadWorkspace);
        return order;
      }),
    [guard, loadWorkspace, run],
  );

  const editOrder = useCallback(
    (id: string, patch: api.OrderChanges) =>
      run(async () => {
        const order = await api.updateOrder(id, patch);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
  );

  const deleteOrder = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteOrder(id);
        setState((current) => ({ ...current, orders: current.orders.filter((order) => order.id !== id) }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
  );

  const updateOrderStatus = useCallback(
    (id: string, status: Order["status"]) =>
      run(async () => {
        const order = await api.updateOrderStatus(id, status);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
      }).then(() => true, () => false),
    [run],
  );

  const markOrderPaid = useCallback(
    (id: string) =>
      run(async () => {
        const payment = await api.getPaymentForOrder(id);
        if (!payment) throw new Error("No payment record was found for this order.");
        await api.payPayment(payment.id);
        const order = await api.getOrder(id);
        setState((current) => ({ ...current, orders: upsert(current.orders, order) }));
      }).then(() => true, () => false),
    [run],
  );

  const addProduct = useCallback(
    (product: api.NewProduct) =>
      run(async () => {
        const created = await api.createProduct(product);
        setState((current) => ({ ...current, products: upsert(current.products, created) }));
      }),
    [run],
  );

  const updateProduct = useCallback(
    (id: string, patch: api.ProductPatch) =>
      run(async () => {
        const product = await api.updateProduct(id, patch);
        setState((current) => ({ ...current, products: upsert(current.products, product) }));
      }),
    [run],
  );

  const deleteProduct = useCallback(
    (id: string) =>
      run(async () => {
        const result = await api.deleteProduct(id);
        setState((current) => ({
          ...current,
          products: "archived" in result
            ? current.products.map((product) => product.id === id ? { ...product, status: "archived" } : product)
            : current.products.filter((product) => product.id !== id),
        }));
        await guard(loadWorkspace);
        return result;
      }),
    [guard, loadWorkspace, run],
  );

  const restock = useCallback(
    (productId: string, quantity: number, reference: string) =>
      run(async () => {
        const product = state.products.find((item) => item.id === productId);
        if (!product) throw new Error("Product not found.");
        const movement = await api.restockProduct(productId, quantity, product.warehouse, reference);
        setState((current) => ({
          ...current,
          products: current.products.map((item) =>
            item.id === productId ? { ...item, stock: item.stock + movement.quantity } : item,
          ),
          movements: [movement, ...current.movements],
        }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run, state.products],
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) =>
      run(async () => {
        const saved = await api.updateWorkspaceSettings(patch);
        setState((current) => ({ ...current, settings: saved }));
      }),
    [run],
  );

  const setStock = useCallback(
    (id: string, change: api.StockChange) =>
      run(async () => {
        const { stock, movement } = await api.setProductStock(id, change);
        setState((current) => ({
          ...current,
          products: current.products.map((product) => product.id === id ? { ...product, stock } : product),
          movements: movement ? [movement, ...current.movements] : current.movements,
        }));
        await guard(loadWorkspace);
      }),
    [guard, loadWorkspace, run],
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
      orderDraft,
      setOrderDraft,
      hydrated,
      user,
      error,
      refresh: bootstrap,
      addCustomer,
      updateCustomer,
      updateCustomerCompany,
      deleteCustomer,
      addLead,
      moveLead,
      updateLead,
      deleteLead,
      addOrder,
      editOrder,
      deleteOrder,
      updateOrderStatus,
      markOrderPaid,
      addProduct,
      updateProduct,
      deleteProduct,
      restock,
      setStock,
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
      deleteCustomer,
      deleteLead,
      deleteMetric,
      deleteOrder,
      deleteProduct,
      editOrder,
      error,
      hydrated,
      markOrderPaid,
      moveLead,
      reloadWorkspace,
      orderDraft,
      restock,
      setStock,
      saveMetric,
      state,
      updateCustomer,
      updateCustomerCompany,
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
