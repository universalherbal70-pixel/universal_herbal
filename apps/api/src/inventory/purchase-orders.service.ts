import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { PurchaseOrder, PurchaseOrderStatus } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { CreatePurchaseOrderDto } from "./dto/purchase-order.dto";

const include = { items: { orderBy: { id: "asc" as const } } };

function serialize(order: Prisma.PurchaseOrderGetPayload<{ include: typeof include }>): PurchaseOrder {
  return { ...order, status: order.status as PurchaseOrderStatus, createdAt: order.createdAt.toISOString(), approvedAt: order.approvedAt?.toISOString() ?? null };
}

@Injectable()
export class PurchaseOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const orders = await this.prisma.purchaseOrder.findMany({ include, orderBy: { createdAt: "desc" } });
    return orders.map(serialize);
  }

  async create(dto: CreatePurchaseOrderDto) {
    const productIds = dto.items.map((item) => item.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, status: "active" },
      select: { id: true, name: true, sku: true },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));
    const items = dto.items.map(({ productId, quantity, unitCost }) => {
      const product = productsById.get(productId);
      if (!product) throw new BadRequestException("Select an active product for each line item.");
      return { productId, quantity, unitCost, name: product.name, sku: product.sku };
    });
    const total = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
    if (total > 2_147_483_647) throw new BadRequestException("The purchase order total is too large.");

    const order = await this.prisma.purchaseOrder.create({
      data: {
        number: `PO-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
        supplier: dto.supplier,
        status: dto.status,
        expectedOn: dto.expectedOn,
        notes: dto.notes?.trim() || null,
        total,
        items: { create: items },
      },
      include,
    });
    return serialize(order);
  }
}
