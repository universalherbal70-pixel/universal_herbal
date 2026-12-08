import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { InventoryMovement, StockHealth, StockItem } from "@herbal/types";
import type { Product } from "@prisma/client";
import { mapMovement } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { AdjustStockDto, RestockDto, SetStockDto } from "./dto/inventory.dto";
import type { CreateVendorDto } from "./dto/vendor.dto";

const vendorFields = { id: true, name: true, contactName: true, email: true, phone: true, address: true } as const;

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

  listVendors() {
    return this.prisma.vendor.findMany({ select: vendorFields, orderBy: [{ name: "asc" }, { id: "asc" }] });
  }

  createVendor(dto: CreateVendorDto) {
    return this.prisma.vendor.create({
      select: vendorFields,
      data: {
        name: dto.name,
        contactName: dto.contactName?.trim() || null,
        email: dto.email ?? null,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
      },
    });
  }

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
          href: `/products?search=${encodeURIComponent(product.sku)}`,
        },
      }),
    ]);

    return mapMovement(movement);
  }

  async adjust(dto: AdjustStockDto, actor: string): Promise<InventoryMovement> {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException("Product not found");
    return this.recordAdjustment(product, dto.quantity, dto.warehouse, dto.reference, actor);
  }

  async setStock(id: string, dto: SetStockDto, actor: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException("Product not found");
    if (product.stock !== dto.expectedQuantity || product.warehouse !== dto.expectedWarehouse) {
      throw new ConflictException("Stock has changed. Refresh inventory and try again.");
    }

    const difference = dto.quantity - product.stock;
    const movement = difference === 0
      ? null
      : await this.recordAdjustment(product, difference, product.warehouse, dto.reference, actor);
    return { stock: dto.quantity, movement };
  }

  private async recordAdjustment(
    product: Pick<Product, "id" | "stock" | "warehouse" | "name" | "sku">,
    quantity: number,
    warehouse: string,
    reference: string,
    actor: string,
  ): Promise<InventoryMovement> {
    const nextStock = product.stock + quantity;
    if (nextStock < 0) {
      throw new BadRequestException("Adjustment would take stock below zero");
    }

    const movement = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product.updateMany({
        where: { id: product.id, stock: product.stock, warehouse: product.warehouse },
        data: { stock: nextStock, warehouse },
      });
      if (!result.count) throw new ConflictException("Stock has changed. Refresh inventory and try again.");

      const movement = await tx.inventoryMovement.create({
        data: {
          productId: product.id,
          type: "adjustment",
          quantity,
          reference,
          warehouse,
          createdBy: actor,
        },
      });
      await tx.activity.create({
        data: {
          kind: "stock",
          title: "Stock adjusted",
          detail: `${product.name} · ${quantity > 0 ? "+" : ""}${quantity} units · ${reference}`,
          actor,
          href: `/products?search=${encodeURIComponent(product.sku)}`,
        },
      });
      return movement;
    });

    return mapMovement(movement);
  }
}
