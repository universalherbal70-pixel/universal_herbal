import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Order, OrderStatus } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import { mapOrder } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateOrderDto, OrderQuoteDto, UpdateOrderDto } from "./dto/order.dto";

export interface OrderQuery extends PageQuery {
  status?: string;
  paymentStatus?: string;
  customerId?: string;
  channel?: string;
  from?: string;
  to?: string;
}

const TAX_RATE = 0.05;
const FREE_SHIPPING = 2500;
const STANDARD_SHIPPING = 120;
const SORTS = new Set(["createdAt", "total", "expectedAt", "number"]);
const hasPaymentHistory = (status: string | undefined) =>
  status === "paid" || status === "partial" || status === "refunded";

const withRelations = {
  customer: true,
  items: true,
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: OrderQuery): Prisma.OrderWhereInput {
    return {
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.channel ? { channel: query.channel } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { number: { contains: query.search, mode: "insensitive" } },
              { city: { contains: query.search, mode: "insensitive" } },
              { customer: { name: { contains: query.search, mode: "insensitive" } } },
              { customer: { company: { contains: query.search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
  }

  async findAll(query: OrderQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "createdAt";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where = this.where(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: withRelations,
        orderBy: [{ [sort]: direction }, { id: "asc" }],
        skip,
        take,
      }),
      this.prisma.order.count({ where }),
    ]);

    return paginate(rows.map(mapOrder), total, page, pageSize);
  }

  async summary() {
    const [groups, revenue, pending] = await Promise.all([
      this.prisma.order.groupBy({ by: ["status"], _count: { _all: true }, _sum: { total: true } }),
      this.prisma.order.aggregate({
        where: { status: { not: "cancelled" } },
        _sum: { total: true },
        _avg: { total: true },
      }),
      this.prisma.order.aggregate({
        where: { paymentStatus: { in: ["pending", "overdue", "partial"] } },
        _sum: { total: true },
        _count: { _all: true },
      }),
    ]);

    const statuses = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];
    return {
      statuses: statuses.map((status) => {
        const group = groups.find((item) => item.status === status);
        return { status, count: group?._count._all ?? 0, value: group?._sum.total ?? 0 };
      }),
      revenue: revenue._sum.total ?? 0,
      averageOrderValue: Math.round(revenue._avg.total ?? 0),
      outstanding: pending._sum.total ?? 0,
      outstandingOrders: pending._count._all,
    };
  }

  async findOne(id: string): Promise<Order> {
    const row = await this.prisma.order.findUnique({ where: { id }, include: withRelations });
    if (!row) throw new NotFoundException("Order not found");
    return mapOrder(row);
  }

  private async nextNumber(): Promise<string> {
    const now = new Date();
    const prefix = `UH-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
    let sequence = (await this.prisma.order.count({ where: { number: { startsWith: `${prefix}-` } } })) + 1;

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const number = `${prefix}-${String(sequence).padStart(3, "0")}`;
      const exists = await this.prisma.order.findUnique({ where: { number } });
      if (!exists) return number;
      sequence += 1;
    }
    throw new BadRequestException("Could not allocate an order number — try again");
  }

  private async priceOrder(dto: OrderQuoteDto) {
    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.items.map((item) => item.productId) } },
    });

    const lines = dto.items.map((item) => {
      const product = products.find((row) => row.id === item.productId);
      if (!product) throw new BadRequestException(`Product ${item.productId} was not found`);
      if (product.status === "archived") throw new BadRequestException(`${product.name} is archived`);
      if (product.stock < item.quantity) {
        throw new BadRequestException(`Only ${product.stock} units of ${product.name} are in stock`);
      }
      return { product, quantity: item.quantity };
    });

    const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
    const tax = Math.round(subtotal * TAX_RATE);
    const shipping = dto.shipping ?? (subtotal >= FREE_SHIPPING ? 0 : STANDARD_SHIPPING);
    const discount = Math.min(dto.discount ?? 0, subtotal + tax + shipping);
    const total = subtotal + tax + shipping - discount;
    return { lines, subtotal, tax, shipping, discount, total };
  }

  async quote(dto: OrderQuoteDto) {
    const { subtotal, tax, shipping, discount, total } = await this.priceOrder(dto);
    return { subtotal, tax, shipping, discount, total };
  }

  async create(dto: CreateOrderDto, userId: string): Promise<Order> {
    if (dto.status === "shipped") {
      throw new BadRequestException("Pack the order and assign a courier before dispatch.");
    }
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw new NotFoundException("Customer not found");

    const { lines, subtotal, tax, shipping, discount, total } = await this.priceOrder(dto);
    const number = await this.nextNumber();
    const now = new Date();
    const expectedAt = dto.expectedAt
      ? new Date(dto.expectedAt)
      : new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          number,
          customerId: customer.id,
          status: dto.status ?? "pending",
          paymentStatus: "pending",
          paymentMethod: dto.paymentMethod,
          subtotal,
          tax,
          shipping,
          discount,
          total,
          city: customer.city,
          channel: dto.channel ?? "web",
          expectedAt,
          ownerId: userId,
          note: dto.note,
          items: {
            create: lines.map((line) => ({
              productId: line.product.id,
              name: line.product.name,
              sku: line.product.sku,
              quantity: line.quantity,
              unitPrice: line.product.price,
              accent: line.product.accent,
            })),
          },
          payment: {
            create: {
              amount: total,
              method: dto.paymentMethod,
              status: "pending",
              reference: `PAY-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`,
              dueAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            },
          },
        },
        include: withRelations,
      });

      for (const line of lines) {
        const stock = await tx.product.updateMany({
          where: { id: line.product.id, status: { not: "archived" }, stock: { gte: line.quantity } },
          data: {
            stock: { decrement: line.quantity },
            soldThisMonth: { increment: line.quantity },
          },
        });
        if (!stock.count) throw new BadRequestException(`${line.product.name} is unavailable in the requested quantity`);
        await tx.inventoryMovement.create({
          data: {
            productId: line.product.id,
            type: "out",
            quantity: line.quantity,
            reference: number,
            warehouse: line.product.warehouse,
            createdBy: "API",
          },
        });
      }

      await tx.activity.create({
        data: {
          kind: "order",
          title: `Order ${number} created`,
          detail: `${customer.name} · ${lines.length} line${lines.length === 1 ? "" : "s"} · ₹${total.toLocaleString("en-IN")}`,
          actor: "API",
          actorId: userId,
          href: `/orders/${created.id}`,
        },
      });

      return created;
    });

    return mapOrder(order);
  }

  async update(id: string, dto: UpdateOrderDto): Promise<Order> {
    const order = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id },
        include: { items: true, payment: true },
      });
      if (!existing) throw new NotFoundException("Order not found");

      if (existing.status === "cancelled" && dto.status && dto.status !== "cancelled") {
        throw new BadRequestException("A cancelled order cannot be reopened — create a new order");
      }
      if ([existing.paymentStatus, existing.payment?.status].some(hasPaymentHistory)
          && ((dto.discount !== undefined && dto.discount !== existing.discount)
            || (dto.paymentMethod !== undefined && dto.paymentMethod !== existing.paymentMethod))) {
        throw new BadRequestException("Discount and payment method cannot be changed after payment is recorded");
      }

      const nextStatus = dto.status ?? existing.status;
      const courierPartner = dto.courierPartner?.trim();
      if (dto.courierPartner !== undefined && (
        !courierPartner || existing.status !== "packed" || !["packed", "shipped"].includes(nextStatus)
      )) {
        throw new BadRequestException("Choose a courier for a packed order.");
      }
      if (nextStatus === "shipped" && existing.status !== "shipped" &&
          (existing.status !== "packed" || !(courierPartner ?? existing.courierPartner))) {
        throw new BadRequestException("Pack the order and assign a courier before dispatch.");
      }
      let paymentStatus = dto.paymentStatus ?? existing.paymentStatus;
      let paidAt = existing.payment?.paidAt ?? null;
      const isCancelling = dto.status === "cancelled" && existing.status !== "cancelled";
      const isDelivered = dto.status === "delivered" && existing.status !== "delivered";

      if (isCancelling) {
        if (existing.paymentStatus === "paid") paymentStatus = "refunded";
        else if (!hasPaymentHistory(existing.paymentStatus)) paymentStatus = "pending";
      }
      if (isDelivered && (dto.paymentMethod ?? existing.paymentMethod) === "cod" && paymentStatus !== "paid") {
        paymentStatus = "paid";
        paidAt = new Date();
      }
      if (paymentStatus === "paid" && !paidAt) paidAt = new Date();
      if (paymentStatus !== "paid" && paymentStatus !== "partial") paidAt = null;

      const discount = Math.min(dto.discount ?? existing.discount, existing.subtotal + existing.tax + existing.shipping);
      const total = existing.subtotal + existing.tax + existing.shipping - discount;

      const updated = await tx.order.update({
        where: { id },
        data: {
          status: nextStatus,
          courierPartner: ["pending", "confirmed", "cancelled"].includes(nextStatus) ? null : courierPartner,
          paymentStatus,
          paymentMethod: dto.paymentMethod,
          discount,
          total,
          expectedAt: dto.expectedAt ? new Date(dto.expectedAt) : undefined,
          note: dto.note,
        },
        include: withRelations,
      });

      if (isCancelling) {
        for (const item of existing.items) {
          const product = await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
            select: { warehouse: true },
          });
          await tx.inventoryMovement.create({
            data: {
              productId: item.productId,
              type: "in",
              quantity: item.quantity,
              reference: `${existing.number} cancelled`,
              warehouse: product.warehouse,
              createdBy: "API",
            },
          });
        }
      }

      if (existing.payment) {
        await tx.payment.update({
          where: { orderId: id },
          data: {
            amount: paymentStatus === "partial" || paymentStatus === "refunded" ? existing.payment.amount : total,
            status: paymentStatus,
            paidAt,
            method: dto.paymentMethod ?? existing.payment.method,
          },
        });
      }

      if (dto.status && dto.status !== existing.status) {
        await tx.activity.create({
          data: {
            kind: "order",
            title: `Order ${existing.number} ${dto.status}`,
            detail: dto.note ?? `${updated.customer.name} · status updated`,
            actor: "API",
            href: `/orders/${id}`,
          },
        });
      }

      return updated;
    }, { isolationLevel: "Serializable" });

    return mapOrder(order);
  }

  async remove(id: string) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true, payment: true },
      });
      if (!order) throw new NotFoundException("Order not found");
      if (!["pending", "cancelled"].includes(order.status)) {
        throw new BadRequestException("Only pending or cancelled orders can be deleted");
      }
      const paymentStatuses = [order.paymentStatus, order.payment?.status];
      if (paymentStatuses.some(hasPaymentHistory)) {
        throw new BadRequestException("Orders with payment history cannot be deleted");
      }
      if (order.status === "pending") {
        for (const item of order.items) {
          const product = await tx.product.findUniqueOrThrow({ where: { id: item.productId } });
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { increment: item.quantity },
              soldThisMonth: { decrement: Math.min(product.soldThisMonth, item.quantity) },
            },
          });
          await tx.inventoryMovement.create({
            data: {
              productId: item.productId,
              type: "in",
              quantity: item.quantity,
              reference: `${order.number} deleted`,
              warehouse: product.warehouse,
              createdBy: "API",
            },
          });
        }
      }
      await tx.order.delete({ where: { id } });
    }, { isolationLevel: "Serializable" });
    return { id, deleted: true };
  }

  async timeline(id: string) {
    await this.findOne(id);
    const order = await this.prisma.order.findUnique({ where: { id }, select: { number: true } });
    const activities = await this.prisma.activity.findMany({
      where: { OR: [{ href: `/orders/${id}` }, { title: { contains: order?.number ?? "" } }] },
      orderBy: { createdAt: "desc" },
    });
    return activities.map((row) => ({
      id: row.id,
      title: row.title,
      detail: row.detail,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
