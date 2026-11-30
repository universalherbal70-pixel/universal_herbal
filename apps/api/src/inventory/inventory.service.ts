import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { InventoryMovement, StockHealth, StockItem } from "@herbal/types";
import { mapMovement } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { AdjustStockDto, RestockDto } from "./dto/inventory.dto";

const healthOf = (onHand: number, reorderLevel: number): StockHealth => {
  if (onHand <= 0) return "out";
  if (onHand <= reorderLevel * 0.5) return "critical";
  if (onHand <= reorderLevel) return "low";
  return "healthy";
};

const accentPair = (value: string[]): [string, string] =>
  value.length >= 2 ? [value[0], value[1]] : ["#3F7D5B", "#C58A2C"];

export interface MovementQuery extends PageQuery {
  productId?: string;
  type?: string;
  warehouse?: string;
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [products, reservedGroups] = await Promise.all([
      this.prisma.product.findMany({ orderBy: { name: "asc" } }),
      this.prisma.orderItem.groupBy({
        by: ["productId"],
        where: { order: { status: { in: ["pending", "confirmed", "packed"] } } },
        _sum: { quantity: true },
      }),
    ]);

    const items: StockItem[] = products.map((product) => {
      const reserved = reservedGroups.find((group) => group.productId === product.id)?._sum.quantity ?? 0;
      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        warehouse: product.warehouse,
        onHand: product.stock,
        reserved,
        reorderLevel: product.reorderLevel,
        health: healthOf(product.stock, product.reorderLevel),
        accent: accentPair(product.accent),
      };
    });

    const summary = {
      skus: items.length,
      onHand: items.reduce((sum, item) => sum + item.onHand, 0),
      reserved: items.reduce((sum, item) => sum + item.reserved, 0),
      healthy: items.filter((item) => item.health === "healthy").length,
      low: items.filter((item) => item.health === "low").length,
      critical: items.filter((item) => item.health === "critical").length,
      out: items.filter((item) => item.health === "out").length,
      stockValue: products.reduce((sum, product) => sum + product.stock * product.cost, 0),
    };

    return { items, summary };
  }

  async movements(query: MovementQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const where = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.warehouse ? { warehouse: query.warehouse } : {}),
      ...(query.search
        ? { reference: { contains: query.search, mode: "insensitive" as const } }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.inventoryMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);

    return paginate(rows.map(mapMovement), total, page, pageSize);
  }

  async restock(dto: RestockDto, actor: string): Promise<InventoryMovement> {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException("Product not found");

    const [, movement] = await this.prisma.$transaction([
      this.prisma.product.update({
        where: { id: product.id },
        data: { stock: { increment: dto.quantity }, warehouse: dto.warehouse },
      }),
      this.prisma.inventoryMovement.create({
        data: {
          productId: product.id,
          type: "in",
          quantity: dto.quantity,
          reference: dto.reference,
          warehouse: dto.warehouse,
          createdBy: actor,
        },
      }),
      this.prisma.activity.create({
        data: {
          kind: "stock",
          title: "Stock replenished",
          detail: `${product.name} · +${dto.quantity} units at ${dto.warehouse}`,
          actor,
          href: `/inventory`,
        },
      }),
    ]);

    return mapMovement(movement);
  }

  async adjust(dto: AdjustStockDto, actor: string): Promise<InventoryMovement> {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException("Product not found");

    const nextStock = product.stock + dto.quantity;
    if (nextStock < 0) {
      throw new BadRequestException("Adjustment would take stock below zero");
    }

    const [, movement] = await this.prisma.$transaction([
      this.prisma.product.update({
        where: { id: product.id },
        data: { stock: nextStock, warehouse: dto.warehouse },
      }),
      this.prisma.inventoryMovement.create({
        data: {
          productId: product.id,
          type: "adjustment",
          quantity: dto.quantity,
          reference: dto.reference,
          warehouse: dto.warehouse,
          createdBy: actor,
        },
      }),
      this.prisma.activity.create({
        data: {
          kind: "stock",
          title: "Stock adjusted",
          detail: `${product.name} · ${dto.quantity > 0 ? "+" : ""}${dto.quantity} units · ${dto.reference}`,
          actor,
          href: `/inventory`,
        },
      }),
    ]);

    return mapMovement(movement);
  }
}
