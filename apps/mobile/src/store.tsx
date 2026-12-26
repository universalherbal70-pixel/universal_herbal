import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  Customer,
  InventoryMovement,
  Lead,
  LeadStage,
  Order,
  Payment,
  Product,
  SessionUser,
  WorkspaceCharts,
  WorkspaceSettings,
} from "@herbal/types";
import {
  ApiError,
  api,
  clearAccessToken,
  fetchWorkspace,
  getAccessToken,
  setAccessToken,
  type DashboardInsights,
  type NewCustomerInput,
  type WorkspaceSnapshot,
} from "@/api";
import { nextOrderStatus } from "@/format";

type SettingKey = "lowStockAlerts" | "weeklyDigest" | "orderNotifications";

interface WorkspaceState {
  customers: Customer[];
  leads: Lead[];
  orders: Order[];
  products: Product[];
  movements: InventoryMovement[];
  dashboard: DashboardInsights | null;
  charts: WorkspaceCharts;
  settings: WorkspaceSettings;
}

interface AppContextValue extends WorkspaceState {
  hydrated: boolean;
  signedIn: boolean;
  user: SessionUser | null;
  email: string;
  signIn: (email: string, password: string) => Promise<SessionUser>;
  signUp: (name: string, email: string, password: string) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  addCustomer: (input: NewCustomerInput) => Promise<Customer>;
  advanceOrder: (id: string, courier?: string) => Promise<Order | null>;
  advanceLead: (id: string) => Promise<Lead | null>;
  markOrderPaid: (id: string) => Promise<Payment | null>;
  restock: (productId: string, quantity?: number) => Promise<InventoryMovement>;
  toggleSetting: (key: SettingKey) => Promise<WorkspaceSettings>;
  reloadWorkspace: () => Promise<void>;
}

const emptyState = (): WorkspaceState => ({
  customers: [],
  leads: [],
  orders: [],
  products: [],
  movements: [],
  dashboard: null,
  charts: { weeklyRevenue: [], monthlyTargets: [], customerGrowth: [] },
  settings: {
    name: "",
    email: "",
    phone: "",
    businessName: "",
    gstin: "",
    address: "",
    currency: "",
    lowStockAlerts: false,
    weeklyDigest: false,
    orderNotifications: false,
  },
});

const nextLeadStage: Partial<Record<LeadStage, LeadStage>> = {
  new: "contacted",
  contacted: "qualified",
  qualified: "proposal",
  proposal: "negotiation",
  negotiation: "won",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(emptyState);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  const applyWorkspace = useCallback((snapshot: WorkspaceSnapshot) => {
    setState({
      customers: snapshot.customers,
      leads: snapshot.leads,
      orders: snapshot.orders,
      products: snapshot.products,
      movements: snapshot.movements,
      dashboard: snapshot.dashboard,
      charts: snapshot.charts,
      settings: snapshot.settings,
    });
  }, []);

  const reloadWorkspace = useCallback(async () => {
    applyWorkspace(await fetchWorkspace());
  }, [applyWorkspace]);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) return;

        const currentUser = await api.me();
        const snapshot = await fetchWorkspace();
        if (!active) return;
        setUser(currentUser);
        setSignedIn(true);
        applyWorkspace(snapshot);
      } catch {
        await clearAccessToken();
        if (active) {
          setUser(null);
          setSignedIn(false);
          setState(emptyState());
        }
      } finally {
        if (active) setHydrated(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyWorkspace]);

  const startSession = useCallback(
    async (response: Awaited<ReturnType<typeof api.login>>) => {
      await setAccessToken(response.accessToken);
      try {
        await reloadWorkspace();
      } catch (error) {
        await clearAccessToken();
        setState(emptyState());
        throw error;
      }
      setUser(response.user);
      setSignedIn(true);
      return response.user;
    },
    [reloadWorkspace],
  );

  const signIn = useCallback(
    async (email: string, password: string) =>
      startSession(await api.login(email.trim().toLowerCase(), password)),
    [startSession],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) =>
      startSession(await api.signup(name.trim(), email.trim().toLowerCase(), password)),
    [startSession],
  );

  const signOut = useCallback(async () => {
    await clearAccessToken();
    setUser(null);
    setSignedIn(false);
    setState(emptyState());
  }, []);

  const refresh = useCallback(async () => {
    const [currentUser, snapshot] = await Promise.all([api.me(), fetchWorkspace()]);
    setUser(currentUser);
    setSignedIn(true);
    applyWorkspace(snapshot);
  }, [applyWorkspace]);

  const addCustomer = useCallback(async (input: NewCustomerInput) => {
    const created = await api.createCustomer(input);
    setState((current) => ({ ...current, customers: [created, ...current.customers] }));
    return created;
  }, []);

  const advanceOrder = useCallback(
    async (id: string, courier?: string) => {
      const currentOrder = state.orders.find((order) => order.id === id);
      const status = currentOrder ? nextOrderStatus[currentOrder.status] : undefined;
      if (!status) return null;

      const updated = await api.updateOrderStatus(id, status, courier);
      setState((current) => ({
        ...current,
        orders: current.orders.map((order) => (order.id === id ? updated : order)),
      }));
      return updated;
    },
    [state.orders],
  );

  const advanceLead = useCallback(
    async (id: string) => {
      const currentLead = state.leads.find((lead) => lead.id === id);
      const stage = currentLead ? nextLeadStage[currentLead.stage] : undefined;
      if (!stage) return null;

      const probability =
        stage === "won"
          ? 100
          : Math.min(95, (currentLead!.probability ?? 0) + (stage === "negotiation" ? 10 : 15));
      const updated = await api.updateLead(id, { stage, probability });
      setState((current) => ({
        ...current,
        leads: current.leads.map((lead) => (lead.id === id ? updated : lead)),
      }));
      return updated;
    },
    [state.leads],
  );

  const markOrderPaid = useCallback(async (id: string) => {
    const payment = await api.paymentForOrder(id);
    if (!payment) throw new ApiError("No payment record was found for this order.", 404);

    const paid = await api.pay(payment.id);
    setState((current) => ({
      ...current,
      orders: current.orders.map((order) =>
        order.id === id
          ? {
              ...order,
              paymentStatus: paid.status,
              status:
                order.status === "pending" && paid.status === "paid" ? "confirmed" : order.status,
            }
          : order,
      ),
    }));
    return paid;
  }, []);

  const restock = useCallback(
    async (productId: string, quantity = 50) => {
      const product = state.products.find((item) => item.id === productId);
      if (!product) throw new ApiError("This product is no longer available.", 404);

      const movement = await api.restock({
        productId,
        quantity,
        warehouse: product.warehouse,
        reference: `MOB-${new Date().toISOString()}`,
      });
      setState((current) => ({
        ...current,
        products: current.products.map((item) =>
          item.id === productId ? { ...item, stock: item.stock + movement.quantity } : item,
        ),
        movements: [movement, ...current.movements],
      }));
      return movement;
    },
    [state.products],
  );

  const toggleSetting = useCallback(
    async (key: SettingKey) => {
      const updated = await api.updateSettings({ [key]: !state.settings[key] });
      setState((current) => ({ ...current, settings: updated }));
      return updated;
    },
    [state.settings],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ...state,
      hydrated,
      signedIn,
      user,
      email: user?.email ?? "",
      signIn,
      signUp,
      signOut,
      refresh,
      addCustomer,
      advanceOrder,
      advanceLead,
      markOrderPaid,
      restock,
      toggleSetting,
      reloadWorkspace,
    }),
    [
      state,
      hydrated,
      signedIn,
      user,
      signIn,
      signUp,
      signOut,
      refresh,
      addCustomer,
      advanceOrder,
      advanceLead,
      markOrderPaid,
      restock,
      toggleSetting,
      reloadWorkspace,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
