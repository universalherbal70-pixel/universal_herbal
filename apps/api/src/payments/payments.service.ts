import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Payment } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import { mapPayment } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { RecordPaymentDto } from "./dto/payment.dto";

export interface PaymentQuery extends PageQuery {
  status?: string;
  method?: string;
  orderId?: string;
  from?: string;
  to?: string;
}

const include = {
  order: { include: { customer: true } },
} satisfies Prisma.PaymentInclude;

const SORTS = new Set(["amount", "dueAt", "paidAt", "createdAt"]);

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: PaymentQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "dueAt";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where: Prisma.PaymentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.method ? { method: query.method } : {}),
      ...(query.orderId ? { orderId: query.orderId } : {}),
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
              { reference: { contains: query.search, mode: "insensitive" } },
              { order: { number: { contains: query.search, mode: "insensitive" } } },
              { order: { customer: { name: { contains: query.search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({ where, include, orderBy: [{ [sort]: direction }, { id: "asc" }], skip, take }),
      this.prisma.payment.count({ where }),
    ]);

    return paginate(rows.map(mapPayment), total, page, pageSize);
  }

  async summary() {
    const [collected, outstanding, overdue, refunded] = await Promise.all([
      this.prisma.payment.aggregate({ where: { status: "paid" }, _sum: { amount: true } }),
      this.prisma.payment.aggregate({
        where: { status: { in: ["pending", "partial", "overdue"] } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.payment.count({ where: { status: "overdue" } }),
      this.prisma.payment.aggregate({ where: { status: "refunded" }, _sum: { amount: true } }),
    ]);

    return {
      collected: collected._sum.amount ?? 0,
      outstanding: outstanding._sum.amount ?? 0,
      outstandingCount: outstanding._count._all,
      overdue,
      refunded: refunded._sum.amount ?? 0,
    };
  }

  async findOne(id: string): Promise<Payment> {
    const row = await this.prisma.payment.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException("Payment not found");
    return mapPayment(row);
  }

  async findByOrder(orderId: string): Promise<Payment | null> {
    const row = await this.prisma.payment.findUnique({ where: { orderId }, include });
    return row ? mapPayment(row) : null;
  }

  async markPaid(id: string, actor: string): Promise<Payment> {
    const existing = await this.prisma.payment.findUnique({
      where: { id },
      include: { order: { include: { customer: true } } },
    });
    if (!existing) throw new NotFoundException("Payment not found");
    if (existing.status === "paid") return mapPayment(existing);

    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: { status: "paid", paidAt: now, amount: existing.order.total },
        include,
      });
      await tx.order.update({
        where: { id: existing.orderId },
        data: {
          paymentStatus: "paid",
          ...(existing.order.status === "pending" ? { status: "confirmed" } : {}),
        },
      });
      await tx.activity.create({
        data: {
          kind: "payment",
          title: `Payment received for ${existing.order.number}`,
          detail: `₹${updated.amount.toLocaleString("en-IN")} · ${updated.method}`,
          actor,
          href: `/orders/${existing.orderId}`,
        },
      });
      return updated;
    });

    return mapPayment(row);
  }

  async record(id: string, dto: RecordPaymentDto, actor: string): Promise<Payment> {
    const existing = await this.prisma.payment.findUnique({
      where: { id },
      include: { order: { include: { customer: true } } },
    });
    if (!existing) throw new NotFoundException("Payment not found");
    if (existing.status === "paid") throw new BadRequestException("This payment is already settled");

    const total = Math.min(dto.amount, existing.order.total);
    const fullyPaid = total >= existing.order.total;
    const status = fullyPaid ? "paid" : "partial";

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: {
          amount: fullyPaid ? existing.order.total : total,
          method: dto.method,
          status,
          paidAt: fullyPaid ? new Date() : null,
          ...(dto.reference ? { reference: dto.reference } : {}),
        },
        include,
      });
      await tx.order.update({
        where: { id: existing.orderId },
        data: { paymentStatus: status, paymentMethod: dto.method },
      });
      await tx.activity.create({
        data: {
          kind: "payment",
          title: `${fullyPaid ? "Payment received" : "Part payment recorded"}`,
          detail: `${existing.order.number} · ₹${total.toLocaleString("en-IN")} · ${dto.method}`,
          actor,
          href: `/orders/${existing.orderId}`,
        },
      });
      return updated;
    });

    return mapPayment(row);
  }

  async refund(id: string, actor: string): Promise<Payment> {
    const existing = await this.prisma.payment.findUnique({
      where: { id },
      include: { order: { include: { customer: true } } },
    });
    if (!existing) throw new NotFoundException("Payment not found");

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: { status: "refunded", paidAt: null },
        include,
      });
      await tx.order.update({
        where: { id: existing.orderId },
        data: { paymentStatus: "refunded" },
      });
      await tx.activity.create({
        data: {
          kind: "payment",
          title: `Refund issued for ${existing.order.number}`,
          detail: `₹${existing.amount.toLocaleString("en-IN")} returned via ${existing.method}`,
          actor,
          href: `/orders/${existing.orderId}`,
        },
      });
      return updated;
    });

    return mapPayment(row);
  }
}
