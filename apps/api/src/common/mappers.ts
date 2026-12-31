import type { Customer, InventoryMovement, Lead, Order, Payment, Product, User } from "@herbal/types";
import type {
  Activity as ActivityRow,
  Customer as CustomerRow,
  InventoryMovement as MovementRow,
  Lead as LeadRow,
  Order as OrderRow,
  Payment as PaymentRow,
  Product as ProductRow,
  Prisma,
  User as UserRow,
} from "@prisma/client";

const iso = (value: Date | null | undefined): string | null =>
  value ? value.toISOString() : null;

const accentPair = (value: string[]): [string, string] =>
  value.length >= 2 ? [value[0], value[1]] : ["#3F7D5B", "#C58A2C"];

export const mapUser = (row: UserRow): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role as User["role"],
  avatarColor: row.avatarColor,
  initials: row.initials,
  phone: row.phone ?? undefined,
  territory: row.territory ?? undefined,
  lastActiveAt: row.lastActiveAt.toISOString(),
});

export const customerOrderHistory = {
  _count: { select: { orders: true } },
  owner: { select: { name: true } },
  orders: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.CustomerInclude;

export const mapCustomer = (row: Prisma.CustomerGetPayload<{ include: typeof customerOrderHistory }>): Customer => ({
  id: row.id,
  name: row.name,
  company: row.company ?? undefined,
  website: row.website || undefined,
  contactDetails: row.contactDetails as Customer["contactDetails"] ?? undefined,
  email: row.email,
  phone: row.phone,
  type: row.type as Customer["type"],
  status: row.status as Customer["status"],
  city: row.city,
  state: row.state,
  address: {
    line1: row.line1,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    country: row.country,
  },
  lifetimeValue: row.lifetimeValue,
  ordersCount: row._count.orders,
  lastOrderAt: iso(row.orders[0]?.createdAt),
  createdAt: row.createdAt.toISOString(),
  ownerId: row.ownerId ?? "",
  ownerName: row.owner?.name,
  tags: row.tags,
  notes: row.notes ?? undefined,
  accent: row.accent,
  initials: row.initials,
});

export const mapLead = (row: LeadRow & { owner?: { name: string } | null }): Lead => ({
  id: row.id,
  name: row.name,
  company: row.company ?? undefined,
  details: (row.details as Lead["details"] | null) ?? undefined,
  email: row.email,
  phone: row.phone,
  stage: row.stage as Lead["stage"],
  source: row.source as Lead["source"],
  value: row.value,
  probability: row.probability,
  actualCloseAt: row.actualCloseAt?.toISOString(),
  ownerName: row.owner?.name,
  ownerId: row.ownerId ?? "",
  city: row.city,
  createdAt: row.createdAt.toISOString(),
  expectedCloseAt: row.expectedCloseAt.toISOString(),
  tags: row.tags,
  notes: row.notes ?? undefined,
  accent: row.accent,
  initials: row.initials,
});

export const mapProduct = (row: ProductRow): Product => ({
  id: row.id,
  sku: row.sku,
  name: row.name,
  botanicalName: row.botanicalName || row.chemicalName || "",
  chemicalName: row.chemicalName ?? undefined,
  casNumber: row.casNumber ?? undefined,
  grade: row.grade ?? undefined,
  lotNumber: row.lotNumber ?? undefined,
  sdsUrl: row.sdsUrl ?? undefined,
  brand: row.brand ?? undefined,
  principal: row.principal ?? undefined,
  inciName: row.inciName ?? undefined,
  packaging: row.packaging ?? undefined,
  category: row.category as Product["category"],
  form: row.form as Product["form"],
  price: row.price,
  cost: row.cost,
  stock: row.stock,
  reorderLevel: row.reorderLevel,
  warehouse: row.warehouse,
  status: row.status as Product["status"],
  description: row.description,
  benefits: row.benefits,
  accent: accentPair(row.accent),
  unit: row.unit,
  soldThisMonth: row.soldThisMonth,
  rating: row.rating,
});

export const mapMovement = (row: MovementRow): InventoryMovement => ({
  id: row.id,
  productId: row.productId,
  type: row.type as InventoryMovement["type"],
  quantity: row.quantity,
  reference: row.reference,
  warehouse: row.warehouse,
  createdAt: row.createdAt.toISOString(),
  createdBy: row.createdBy,
  voidedAt: row.voidedAt?.toISOString() ?? null,
});

export type OrderWithRelations = OrderRow & {
  customer: CustomerRow;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    accent: string[];
  }>;
};

export const mapOrder = (row: OrderWithRelations): Order => ({
  companyId: row.companyId ?? undefined,
  name: row.name ?? undefined,
  quoteId: row.quoteId ?? undefined,
  id: row.id,
  number: row.number,
  customerId: row.customerId,
  customerName: row.customer.name,
  customerInitials: row.customer.initials,
  items: row.items.map((item) => ({
    productId: item.productId,
    name: item.name,
    sku: item.sku,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    accent: accentPair(item.accent),
  })),
  status: row.status as Order["status"],
  paymentStatus: row.paymentStatus as Order["paymentStatus"],
  paymentMethod: row.paymentMethod as Order["paymentMethod"],
  subtotal: row.subtotal,
  tax: row.tax,
  shipping: row.shipping,
  discount: row.discount,
  total: row.total,
  city: row.city,
  channel: row.channel as Order["channel"],
  courierPartner: row.courierPartner ?? undefined,
  createdAt: row.createdAt.toISOString(),
  expectedAt: row.expectedAt.toISOString(),
  ownerId: row.ownerId ?? "",
  note: row.note ?? undefined,
});

export type PaymentWithRelations = PaymentRow & {
  order: OrderRow & { customer: CustomerRow };
};

export const mapPayment = (row: PaymentWithRelations): Payment => ({
  id: row.id,
  orderId: row.orderId,
  orderNumber: row.order.number,
  customerName: row.order.customer.name,
  customerInitials: row.order.customer.initials,
  amount: row.amount,
  orderTotal: row.order.total,
  method: row.method as Payment["method"],
  status: row.status as Payment["status"],
  paidAt: iso(row.paidAt),
  dueAt: row.dueAt.toISOString(),
  reference: row.reference,
});

export const mapActivity = (row: ActivityRow) => ({
  id: row.id,
  kind: row.kind as "order" | "lead" | "customer" | "payment" | "stock" | "note",
  title: row.title,
  detail: row.detail,
  actor: row.actor,
  createdAt: row.createdAt.toISOString(),
  href: row.href ?? undefined,
});
