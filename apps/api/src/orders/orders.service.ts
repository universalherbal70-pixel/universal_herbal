import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Order, OrderStatus, QuoteLine } from "@herbal/types";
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

const salesOrderFilter: Prisma.OrderWhereInput = { OR: [{ quoteId: { not: null } }, { name: { not: null } }] };

const withRelations = {
  customer: true,
  items: true,
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: OrderQuery): Prisma.OrderWhereInput {
    return {
      AND: salesOrderFilter,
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
              { name: { contains: query.search, mode: "insensitive" } },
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
      this.prisma.order.groupBy({ where: { AND: salesOrderFilter }, by: ["status"], _count: { _all: true }, _sum: { total: true } }),
      this.prisma.order.aggregate({
        where: { AND: salesOrderFilter, status: { not: "cancelled" } },
        _sum: { total: true },
        _avg: { total: true },
      }),
      this.prisma.order.aggregate({
        where: { AND: salesOrderFilter, paymentStatus: { in: ["pending", "overdue", "partial"] } },
        _sum: { total: true },
        _count: { _all: true },
      }),
    ]);

    const statuses = ["pending", "confirmed", "packed", "shipped", "delivered"];
    return {
      statuses: statuses.map((status) => {
        const matching = groups.filter(item => item.status === status);
        return { status, count: matching.reduce((sum, item) => sum + item._count._all, 0),
          value: matching.reduce((sum, item) => sum + (item._sum.total ?? 0), 0) };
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

  private async reserveStock(tx: Prisma.TransactionClient, lines: { product: { id: string; name: string; warehouse: string }; quantity: number }[], number: string) {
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
  }

  private async priceOrder(dto: OrderQuoteDto, db: Prisma.TransactionClient = this.prisma) {
    const products = await db.product.findMany({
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

  private async priceQuotation(dto: CreateOrderDto, userId: string) {
    if (!dto.quoteId) throw new BadRequestException("Missing quotation.");
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const quote = await this.prisma.quote.findFirst({
      where: { id: dto.quoteId, isSample: false, status: { not: "Rejected" },
        ...(hasAdminAccess(user.role) ? {} : { ownerId: userId }) },
      include: { salesOrder: { select: { id: true } } },
    });
    if (!quote || !quote.customerId || quote.customerId !== dto.customerId || quote.currency !== "INR") {
      throw new BadRequestException("Choose an available INR quotation for this customer.");
    }
    if (quote.salesOrder) throw new ConflictException("This quotation already has a sales order.");
    const quoted = quote.lines as unknown as QuoteLine[];
    if (!Array.isArray(quoted) || !quoted.length || quoted.length !== dto.items.length ||
        quoted.some((line, i) => !line.productId || line.productId !== dto.items[i].productId ||
          Number(line.quantity) !== dto.items[i].quantity || !line.unitPrice ||
          !Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0)) {
      throw new BadRequestException("Products and quantities must match the quotation.");
    }
    const { lines } = await this.priceOrder(dto);
    let gross = 0, rebate = 0, taxes = 0;
    for (const line of quoted) {
      const amount = Math.round(Number(line.unitPrice) * Number(line.quantity) * 100);
      const reduction = Math.round(amount * Number(line.discount) / 100);
      gross += amount;
      rebate += reduction;
      taxes += Math.round((amount - reduction) * Number(line.tax) / 100);
    }
    const subtotal = Math.round(gross / 100);
    const discount = Math.round(rebate / 100);
    const total = Math.round((gross - rebate + taxes) / 100);
    const tax = total - subtotal + discount;
    const shipping = 0;
    if (!Number.isSafeInteger(total) || total < 0 || total > 2147483647 || tax < 0 || subtotal > 2147483647) {
      throw new BadRequestException("Check the quotation amounts before placing this order.");
    }
    return { lines, subtotal, tax, shipping, discount, total, quoted, quoteId: quote.id };
  }

  async create(dto: CreateOrderDto, userId: string): Promise<Order> {
    if (dto.status && dto.status !== "pending") throw new BadRequestException("New orders must start pending.");
    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: dto.customerId } });
    if (!dto.quoteId) {
      if (!dto.name?.trim() || !dto.companyId) throw new BadRequestException("Enter an order name and select a company.");
      const company = await this.prisma.businessAccount.findUnique({ where: { id: dto.companyId }, select: { name: true } });
      const ids = (customer.contactDetails as { linkedCompanyIds?: string[] } | null)?.linkedCompanyIds;
      const linked = company && (ids?.length ? ids.includes(dto.companyId) :
        customer.company?.trim().toLowerCase() === company.name.trim().toLowerCase() &&
        await this.prisma.businessAccount.count({ where: { name: { equals: company.name, mode: "insensitive" } } }) === 1);
      if (!linked) throw new BadRequestException("Choose a contact linked to this company.");
      if (dto.discount || dto.shipping != null) throw new BadRequestException("Direct orders use catalogue pricing.");
      if (new Set(dto.items.map(item => item.productId)).size !== dto.items.length)
        throw new BadRequestException("Combine quantities for repeated products.");
    }
    const { lines, subtotal, tax, shipping, discount, total, quoted, quoteId } = dto.quoteId
      ? await this.priceQuotation(dto, userId)
      : { ...await this.priceOrder(dto), quoted: undefined, quoteId: undefined };
    if (!Number.isSafeInteger(total) || total < 0 || total > 2147483647)
      throw new BadRequestException("Order total is outside the supported range.");
    const number = await this.nextNumber();
    const now = new Date();
    const expectedAt = dto.expectedAt
      ? new Date(dto.expectedAt)
      : new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const order = await this.prisma.$transaction(async (tx) => {
      if (quoteId) {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM quotes WHERE id = ${quoteId} AND "customerId" = ${customer.id}
            AND status <> 'Rejected' AND currency = 'INR' AND lines = ${JSON.stringify(quoted)}::jsonb FOR UPDATE
        `;
        if (!locked.length || await tx.order.findUnique({ where: { quoteId } })) {
          throw new ConflictException("Quotation changed or already ordered. Refresh and try again.");
        }
      }
      const created = await tx.order.create({
        data: {
          number,
          customerId: customer.id,
          quoteId,
          companyId: quoteId ? undefined : dto.companyId,
          name: dto.name?.trim(),
          status: "pending",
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
            create: lines.map((line, index) => ({
              productId: line.product.id,
              name: line.product.name,
              sku: line.product.sku,
              quantity: line.quantity,
              unitPrice: quoted ? Math.round(Number(quoted[index].unitPrice)) : line.product.price,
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

      await this.reserveStock(tx, lines, number);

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

  private async appendItems(id: string, items: OrderQuoteDto["items"]): Promise<Order> {
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id }, include: { items: true, payment: true } });
      if (!order) throw new NotFoundException("Order not found");
      if (order.quoteId || !["pending", "confirmed"].includes(order.status) ||
          !order.payment || ![order.paymentStatus, order.payment.status].every(status => ["pending", "overdue"].includes(status))) {
        throw new BadRequestException("Only unpaid direct orders awaiting packing can accept new items.");
      }
      const ids = new Set(order.items.map(item => item.productId));
      for (const item of items) {
        if (ids.has(item.productId)) throw new ConflictException("This product is already on the order.");
        ids.add(item.productId);
      }
      const { lines, subtotal: added } = await this.priceOrder({ items }, tx);
      const subtotal = order.subtotal + added;
      const tax = Math.round(subtotal * TAX_RATE);
      const shipping = subtotal >= FREE_SHIPPING ? 0 : STANDARD_SHIPPING;
      const total = subtotal + tax + shipping - order.discount;
      if (!Number.isSafeInteger(total) || total < 0 || total > 2147483647)
        throw new BadRequestException("Order total is outside the supported range.");
      await this.reserveStock(tx, lines, order.number);
      const payment = await tx.payment.updateMany({
        where: { orderId: id, status: order.payment.status, amount: order.payment.amount },
        data: { amount: total },
      });
      if (!payment.count) throw new ConflictException("Payment changed. Refresh the order.");
      const saved = await tx.order.update({
        where: { id },
        data: {
          subtotal, tax, shipping, total,
          items: { create: lines.map(({ product, quantity }) => ({
            productId: product.id, name: product.name, sku: product.sku, accent: product.accent,
            quantity, unitPrice: product.price,
          })) },
        },
        include: withRelations,
      });
      await tx.activity.create({ data: {
        kind: "order", title: "Line items added to " + order.number,
        detail: lines.map(({ product, quantity }) => product.sku + " x " + quantity).join(", "),
        actor: "API", href: "/orders/" + id,
      } });
      return mapOrder(saved);
    });
  }

  async update(id: string, dto: UpdateOrderDto): Promise<Order> {
    if (dto.addItems) {
      if (Object.entries(dto).some(([key, value]) => key !== "addItems" && value !== undefined))
        throw new BadRequestException("Save new items separately from other order changes.");
      return this.appendItems(id, dto.addItems);
    }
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

      const sequence = ["pending", "confirmed", "packed", "shipped", "delivered"];
      const nextStatus = dto.status ?? existing.status;
      const courierPartner = dto.courierPartner?.trim();
      if (nextStatus !== existing.status && sequence[sequence.indexOf(existing.status) + 1] !== nextStatus) {
        throw new BadRequestException("Advance the order one step at a time.");
      }
      if (dto.courierPartner !== undefined && (existing.status !== "packed" || nextStatus !== "shipped")) {
        throw new BadRequestException("Assign a courier when shipping a packed order.");
      }
      if (nextStatus === "shipped" && existing.status !== "shipped" && !courierPartner) {
        throw new BadRequestException("Choose a courier before shipping.");
      }
      if (existing.quoteId && dto.discount !== undefined && dto.discount !== existing.discount) {
        throw new BadRequestException("The discount must match the quotation.");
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
        where: { id, status: existing.status, updatedAt: existing.updatedAt },
        data: {
          status: nextStatus,
          courierPartner,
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
