import { request } from "../../lib/api";
export const sections = {
  dashboard: "Marketing Dashboard",
  campaigns: "Campaigns",
  audience: "Audience Management",
  "email-marketing": "Email Marketing",
  "whatsapp-marketing": "WhatsApp Marketing",
  "lead-generation": "Lead Generation",
  events: "Events & Exhibitions",
  automation: "Marketing Automation",
  reports: "Marketing Reports",
};
export const channels = ["Email", "WhatsApp", "Product launch", "Sample", "Exhibition", "Retention"];
export const tabs = [
  "Overview",
  "Audience",
  "Products",
  "Content",
  "Leads",
  "Samples",
  "Deals",
  "Budget",
  "Analytics",
  "Activity",
];
export type Plan = {
  name: string;
  channel: string;
  ownerId: string;
  objective: string;
  startAt: string;
  endAt: string;
  products: string[];
  audience: string[];
  accounts: string[];
  documents: string[];
  budget: number;
  expected: number;
  target: number;
  conversion: number;
  subject: string;
  body: string;
  venue: string;
  segment: string;
};
export type Row = {
  id: string;
  name: string;
  channel: string;
  status: string;
  startAt: string | null;
  endAt: string | null;
  version: number;
  plan: Plan | null;
  spend30d: number;
  leads: number;
  reach: string;
  pipeline: number;
  links: { kind: string; recordId: string; createdAt: string }[];
};
export type Detail = Row & {
  events: { id: string; action: string; actor: string; createdAt: string }[];
  deliveries: {
    id: string;
    address: string;
    status: string;
    error: string | null;
    attempts: number;
    updatedAt: string;
  }[];
  _count: { deliveries: number };
};
export type Report = {
  campaigns: Row[];
  deliveries: { campaignId: string; status: string; _count: number }[];
};
export type Named = { id: string; name: string };
export type Catalogue = {
  owners: Named[];
  products: (Named & {
    sku: string;
    inciName: string;
    category: string;
    sdsUrl: string;
    stock: number;
    warehouse: string;
  })[];
  customers: (Named & {
    company: string;
    email: string;
    phone: string;
    type: string;
    city: string;
    tags: string[];
  })[];
  accounts: (Named & { industry: string })[];
  documents: (Named & { category: string })[];
  leads: (Named & { company: string; stage: string; source: string })[];
  deals: (Named & { company: string; stage: string; value: number })[];
  samples: {
    id: string;
    number: number;
    productId: string;
    customerId: string;
    productName: string;
    customerName: string;
    trialStatus: string;
    conversionStatus: string;
    feedback: string;
    dispatchedOn: string;
    trackingNumber: string;
  }[];
  quotes: { id: string; number: string; title: string; status: string }[];
  orders: {
    id: string;
    number: string;
    customerId: string;
    status: string;
    total: number;
    paymentStatus: string;
    courierPartner: string;
    financeDocument: null | {
      number: string;
      totalCents: number;
      paidCents: number;
      creditedCents: number;
      finalizedAt: string;
      status: string;
    };
  }[];
  consents: { channel: string; address: string; state: string; evidence?: string; updatedAt: string }[];
  ready: Record<string, boolean>;
};
export const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
    amount,
  );
export const date = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
export const api = <T>(path: string, body?: unknown, method = body ? "POST" : "GET") =>
  request<T>("marketing/" + path, { method, body: body ? JSON.stringify(body) : undefined });
export const pathFor = (id: string) => "/marketing/campaigns?campaign=" + encodeURIComponent(id);
export function summarize(rows: Row[], data: Catalogue) {
  const linked = rows.flatMap((r) => r.links);
  const ids = (kind: string) => new Set(linked.filter((l) => l.kind === kind).map((l) => l.recordId));
  const leadIds = ids("lead"),
    sampleIds = ids("sample"),
    dealIds = ids("deal"),
    orderIds = ids("order");
  const leads = data.leads.filter((l) => leadIds.has(l.id));
  const samples = data.samples.filter((s) => sampleIds.has(s.id));
  const deals = data.deals.filter((d) => dealIds.has(d.id));
  const orders = data.orders.filter(
    (o) => orderIds.has(o.id) && !["cancelled", "canceled"].includes(o.status.toLowerCase()),
  );
  const revenue = orders.reduce((sum, o) => {
    const f = o.financeDocument;
    return (
      sum +
      (f
        ? f.finalizedAt && !["void", "cancelled"].includes(f.status.toLowerCase())
          ? Math.max(0, f.totalCents - f.creditedCents) / 100
          : 0
        : o.paymentStatus === "paid"
          ? o.total
          : 0)
    );
  }, 0);
  const spend = rows.reduce((total, r) => total + (r.plan ? r.spend30d : 0), 0);
  const customers = new Set(orders.map((o) => o.customerId)).size;
  const counts = {
    leads: leads.length,
    samples: samples.length,
    deals: deals.length,
    orders: orders.length,
    customers,
  };
  return {
    counts,
    leads,
    samples,
    deals,
    orders,
    spend,
    revenue,
    cpl: counts.leads ? money(spend / counts.leads) : "—",
    cac: customers ? money(spend / customers) : "—",
    roi: spend ? (((revenue - spend) * 100) / spend).toFixed(1) + "%" : "—",
  };
}
