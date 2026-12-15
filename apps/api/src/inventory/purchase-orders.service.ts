import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PurchaseOrder, PurchaseOrderDetails, PurchaseOrderStatus } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { CreatePurchaseOrderDto } from "./dto/purchase-order.dto";

const include = {
  _count: { select: { goodsReceipts: true } },
  shipment: { select: { grn: true, arrangement: true, carrier: true, lr: true, vehicle: true, dispatchedAt: true, transitAt: true, tracking: true } },
  items: { orderBy: { id: "asc" as const } },
  sourceQuotation: { select: { id: true, number: true, sourceNumber: true } },
};
const editableOrder = {
  approvedAt: null,
  financeDocument: { is: null },
  goodsReceipts: { none: {} },
  items: { none: { receivedQuantity: { gt: 0 } } },
} satisfies Prisma.PurchaseOrderWhereInput;

function serialize(order: Prisma.PurchaseOrderGetPayload<{ include: typeof include }>): PurchaseOrder {
  const { _count, ...fields } = order;
  const { shipment, items } = fields;
  return { ...fields, receiptCount: _count.goodsReceipts,
    shipment: shipment && { ...shipment, dispatchedAt: shipment.dispatchedAt?.toISOString() ?? null, transitAt: shipment.transitAt?.toISOString() ?? null },
    items,
    details: (order.details as PurchaseOrderDetails | null) ?? undefined, status: order.status as PurchaseOrderStatus, createdAt: order.createdAt.toISOString(), approvedAt: order.approvedAt?.toISOString() ?? null };
}

function orderTotal(subtotal: number, adjustment = 0) {
  const total = subtotal + adjustment;
  if (total < 0 || total > 2_147_483_647) {
    throw new BadRequestException("The purchase order total must be between 0 and 2,147,483,647 rupees.");
  }
  return total;
}

@Injectable()
export class PurchaseOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const orders = await this.prisma.purchaseOrder.findMany({ include, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    return orders.map(serialize);
  }

  async create(dto: CreatePurchaseOrderDto) {
    const { items, subtotal, ...fields } = await this.prepare(dto);
    const order = await this.prisma.purchaseOrder.create({
      data: {
        ...fields,
        total: orderTotal(subtotal, dto.details?.adjustment),
        number: `PO-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
        items: { create: items },
      },
      include,
    });
    return serialize(order);
  }

  async createFromQuotation(quotationId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.purchaseOrder.findUnique({ where: { sourceQuotationId: quotationId }, include });
        if (existing) return serialize(existing);
        const quotation = await tx.purchasingRecord.findFirst({ where: { id: quotationId, kind: "supplier-quotations" } });
        if (!quotation) throw new NotFoundException("Supplier quotation not found.");
        if (quotation.status !== "Received" || !quotation.supplier?.trim()) {
          throw new ConflictException("A supplier quotation must be Received and have a supplier before creating a purchase order.");
        }
        const order = await tx.purchaseOrder.create({
          data: {
            number: `PO-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
            supplier: quotation.supplier,
            status: "draft",
            total: 0,
            sourceQuotationId: quotation.id,
            quotedAmountCents: quotation.amountCents,
            details: { subject: quotation.subject },
          },
          include,
        });
        return serialize(order);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
        const existing = await this.prisma.purchaseOrder.findUnique({ where: { sourceQuotationId: quotationId }, include });
        if (existing) return serialize(existing);
        throw new ConflictException("The quotation changed while the order was being created. Refresh and try again.");
      }
      throw error;
    }
  }

  async update(id: string, dto: CreatePurchaseOrderDto) {
    const { items, subtotal, ...fields } = await this.prepare(dto);
    const order = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.purchaseOrder.updateMany({
        where: { id, ...editableOrder, OR: [{ sourceQuotationId: null }, { supplier: fields.supplier }] }, data: fields,
      });
      if (!count) throw new ConflictException("The order must be unapproved and have no receipts or bills. Linked orders must keep their quoted supplier.");
      const { details } = await tx.purchaseOrder.findUniqueOrThrow({ where: { id }, select: { details: true } });
      const total = orderTotal(subtotal, (details as PurchaseOrderDetails | null)?.adjustment);
      await tx.purchaseOrderItem.deleteMany({ where: { orderId: id } });
      await tx.purchaseOrderItem.createMany({ data: items.map((item) => ({ ...item, orderId: id })) });
      return tx.purchaseOrder.update({ where: { id }, data: { total }, include });
    });
    return serialize(order);
  }

  async remove(id: string) {
    const { count } = await this.prisma.purchaseOrder.deleteMany({ where: { id, ...editableOrder } });
    if (!count) throw new ConflictException("Only unapproved purchase orders without receipts or bills can be deleted.");
    return { id };
  }

  private async prepare(dto: CreatePurchaseOrderDto) {
    const productIds = dto.items.map((item) => item.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, status: "active" },
      select: { id: true, name: true, sku: true },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));
    const items = dto.items.map(({ productId, quantity, unitCost, description }) => {
      const product = productsById.get(productId);
      if (!product) throw new BadRequestException("Select an active product for each line item.");
      return { productId, quantity, unitCost, description: description?.trim() || null, name: product.name, sku: product.sku };
    });
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);

    return {
      supplier: dto.supplier,
      status: dto.status,
      expectedOn: dto.expectedOn || null,
      notes: dto.notes?.trim() || null,
      subtotal,
      details: dto.details && {
        ...dto.details,
        billingAddress: dto.details.billingAddress && { ...dto.details.billingAddress },
        shippingAddress: dto.details.shippingAddress && { ...dto.details.shippingAddress },
      },
      items,
    };
  }
}
