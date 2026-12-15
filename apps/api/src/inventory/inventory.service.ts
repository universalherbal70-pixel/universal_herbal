import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { InventoryMovement, StockItem, SupplierDirectoryEntry, Vendor } from "@herbal/types";
import { warehouseLocation, warehouseLocations } from "@herbal/config";
import { Prisma, type Product } from "@prisma/client";
import { mapMovement } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { stockHealth } from "../common/stock-health";
import { PrismaService } from "../prisma/prisma.service";
import { AdjustStockDto, RestockDto, SaveWarehouseConditionDto, SetStockDto, TransferWarehouseStockDto } from "./dto/inventory.dto";
import type { CreateVendorDto } from "./dto/vendor.dto";

type SupplierFile = Prisma.VendorDocumentCreateWithoutVendorInput;

function supplierProducts(dto: CreateVendorDto) {
  const supplies = dto.supplies?.map(line => ({
    product: line.product.trim(), unit: line.unit.trim(), pricePaise: line.pricePaise,
  }));
  if (supplies && new Set(supplies.map(line => JSON.stringify([line.product.toLowerCase(), line.unit.toLowerCase()]))).size !== supplies.length) {
    throw new BadRequestException("Enter each product and unit only once per supplier.");
  }
  return supplies;
}

const vendorFields = {
  number: true,
  supplies: { select: { product: true, pricePaise: true, unit: true }, orderBy: { product: "asc" } },
  documents: { select: { id: true, kind: true, name: true, createdAt: true }, orderBy: { createdAt: "desc" } },
  id: true, name: true, contactName: true, email: true, phone: true, address: true,
  gstin: true, paymentTerms: true, leadTimeDays: true, active: true, notes: true,
} as const;

function vendorDetails(dto: CreateVendorDto) {
  return {
    name: dto.name.trim(), contactName: dto.contactName?.trim() || null, email: dto.email?.trim() || null,
    phone: dto.phone?.trim() || null, address: dto.address?.trim() || null, gstin: dto.gstin?.trim().toUpperCase() || null,
    paymentTerms: dto.paymentTerms?.trim() || null, leadTimeDays: dto.leadTimeDays ?? null, active: dto.active ?? undefined,
    notes: dto.notes?.trim() || null,
  };
}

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

  warehouseTransfers() {
    return this.prisma.warehouseTransfer.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  }

  warehouseConditions() {
    return this.prisma.warehouseCondition.findMany({ orderBy: { location: "asc" } });
  }

  warehouseDirectory() {
    return this.prisma.warehouseDirectorySetting.findMany();
  }

  createWarehouse(label: string) {
    if (/[/\\\u0000-\u001f]/.test(label) || label === "." || label === "..") {
      throw new BadRequestException("Enter a warehouse name without slashes or control characters.");
    }
    const name = warehouseLocation(label);
    const normalized = name.toLowerCase();
    return this.runSerializable(async (tx) => {
      const [stock, conditions, directory] = await Promise.all([
        tx.product.findMany({ where: { status: { not: "archived" } }, distinct: ["warehouse"], select: { warehouse: true } }),
        tx.warehouseCondition.findMany({ select: { location: true } }),
        tx.warehouseDirectorySetting.findMany({ where: { scope: "warehouse" } }),
      ]);
      if (warehouseLocations.some((location) => location.toLowerCase() === normalized) ||
        stock.some(({ warehouse }) => warehouseLocation(warehouse).toLowerCase() === normalized) ||
        conditions.some(({ location }) => warehouseLocation(location).toLowerCase() === normalized) ||
        directory.some((item) => item.name.toLowerCase() === normalized || item.label.toLowerCase() === label.toLowerCase())) {
        throw new ConflictException("A warehouse with this name is already registered.");
      }
      return tx.warehouseDirectorySetting.create({ data: { scope: "warehouse", name, label } });
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("A warehouse with this name is already registered.");
      }
      throw error;
    });
  }

  changeWarehouseEntry(scope: string, name: string, label?: string) {
    if (scope !== "warehouse" && scope !== "location") throw new BadRequestException("Choose a warehouse or storage location.");
    const key = { scope, name };
    return this.runSerializable(async (tx) => {
      const [locations, conditions, existing] = await Promise.all([
        tx.product.findMany({ where: { status: { not: "archived" } }, distinct: ["warehouse"], select: { warehouse: true } }),
        tx.warehouseCondition.findMany({ select: { location: true } }),
        tx.warehouseDirectorySetting.findUnique({ where: { scope_name: key } }),
      ]);
      const matches = (location: string) => (scope === "warehouse" ? warehouseLocation(location) : location) === name;
      const inUse = locations.some(({ warehouse }) => matches(warehouse)) || conditions.some(({ location }) => matches(location));
      if (!inUse && !existing && !warehouseLocations.some((location) => location === name)) {
        throw new NotFoundException("Warehouse entry not found.");
      }
      if (label === undefined && inUse) {
        throw new ConflictException("Move assigned products and remove storage requirements before archiving this entry.");
      }
      return tx.warehouseDirectorySetting.upsert({
        where: { scope_name: key },
        create: { ...key, label: label ?? name, archived: label === undefined },
        update: label === undefined ? { archived: true } : { label, archived: false },
      });
    });
  }

  async removeWarehouseCondition(location: string) {
    const result = await this.prisma.warehouseCondition.deleteMany({ where: { location } });
    if (!result.count) throw new NotFoundException("Storage condition not found.");
    return { location };
  }

  changeWarehouseTransfer(id: string, actor: string, reference?: string) {
    return this.runSerializable(async (tx) => {
      const transfer = await tx.warehouseTransfer.findUnique({ where: { id } });
      if (!transfer) throw new NotFoundException("Stock transfer not found.");
      if (transfer.voidedAt) throw new ConflictException("This stock transfer is already voided.");
      const changed = await tx.warehouseTransfer.updateMany({
        where: { id, voidedAt: null, reference: transfer.reference },
        data: reference === undefined ? { voidedAt: new Date() } : { reference },
      });
      if (!changed.count) throw new ConflictException("This transfer changed. Refresh and try again.");
      if (reference === undefined) {
        const [laterTransfer, laterMovement] = await Promise.all([
          tx.warehouseTransfer.findFirst({
            where: { productId: transfer.productId, voidedAt: null, createdAt: { gte: transfer.createdAt }, id: { not: id } }, select: { id: true },
          }),
          tx.inventoryMovement.findFirst({ where: { productId: transfer.productId, createdAt: { gte: transfer.createdAt } }, select: { id: true } }),
        ]);
        if (laterTransfer || laterMovement) throw new ConflictException("Stock changed after this transfer. Record a new transfer to move it back.");
        const product = await tx.product.updateMany({
          where: { id: transfer.productId, warehouse: transfer.destination, stock: transfer.quantity, status: { not: "archived" } },
          data: { warehouse: transfer.origin },
        });
        if (!product.count) throw new ConflictException("The product is no longer at the destination with the original quantity.");
      }
      await tx.activity.create({ data: {
        kind: "stock", title: reference === undefined ? "Warehouse transfer voided" : "Warehouse transfer reference edited",
        detail: reference === undefined ? `${transfer.productName} returned to ${transfer.origin} · ${transfer.reference}`
          : `${transfer.productName} · ${transfer.reference} → ${reference}`,
        actor, href: "/inventory/warehouses?section=transfers",
      } });
      return tx.warehouseTransfer.findUniqueOrThrow({ where: { id } });
    });
  }

  private async runSerializable<T>(run: (tx: Prisma.TransactionClient) => Promise<T>) {
    try {
      return await this.prisma.$transaction(run, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("Records changed concurrently. Refresh and try again.");
      }
      throw error;
    }
  }

  saveWarehouseCondition({ location, requirement, notes }: SaveWarehouseConditionDto, actor: string) {
    const data = { requirement, notes: notes?.trim() || null, updatedBy: actor };
    return this.prisma.warehouseCondition.upsert({ where: { location }, create: { location, ...data }, update: data });
  }

  async transferWarehouseStock(dto: TransferWarehouseStockDto, actor: string) {
    if (dto.origin.toLowerCase() === dto.destination.toLowerCase()) {
      throw new BadRequestException("Choose a different destination.");
    }
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: dto.productId } });
      if (!product || product.status === "archived") throw new NotFoundException("Product not found.");
      if (await tx.warehouseArrival.findFirst({ where: { item: { productId: product.id }, releasedAt: null } })) {
        throw new ConflictException("Resolve held receipts before transferring this product to another warehouse.");
      }
      if (product.warehouse !== dto.origin || product.stock <= 0) {
        throw new ConflictException("The stock location or quantity changed. Refresh and try again.");
      }
      const changed = await tx.product.updateMany({
        where: { id: product.id, warehouse: dto.origin, stock: product.stock, status: { not: "archived" } },
        data: { warehouse: dto.destination },
      });
      if (!changed.count) throw new ConflictException("Stock changed. Refresh and try again.");
      return tx.warehouseTransfer.create({
        data: { ...dto, productName: product.name, sku: product.sku, quantity: product.stock, createdBy: actor },
      });
    });
  }

  async vendorDocument(vendorId: string, id: string) {
    const file = await this.prisma.vendorDocument.findFirst({ where: { vendorId, id } });
    if (!file) throw new NotFoundException("Supplier document not found.");
    return file;
  }

  async listVendors(): Promise<Vendor[]> {
    const vendors = await this.prisma.vendor.findMany({ select: vendorFields, orderBy: [{ name: "asc" }, { id: "asc" }] });
    return vendors.map(vendor => ({ ...vendor, documents: vendor.documents.map(file => ({
      ...file, kind: file.kind as "SDS" | "TDS" | "COA", createdAt: file.createdAt.toISOString(),
    })) }));
  }

  async supplierDirectory(): Promise<SupplierDirectoryEntry[]> {
    const [vendors, orders, records, returns, bills] = await Promise.all([
      this.listVendors(),
      this.prisma.purchaseOrder.groupBy({ by: ["supplier"], _count: true }),
      this.prisma.purchasingRecord.groupBy({ by: ["supplier"], where: { supplier: { not: null } }, _count: true }),
      this.prisma.productReturn.groupBy({ by: ["party"], where: { kind: "supplier" }, _count: true }),
      this.prisma.financeDocument.groupBy({ by: ["party"], where: { kind: "bill" }, _count: true }),
    ]);
    const entries = new Map<string, SupplierDirectoryEntry>();
    const get = (name: string, vendor: Vendor | null = null) => {
      const key = name.trim().toLowerCase();
      const entry = entries.get(key) ?? {
        name: name.trim(), vendor, purchaseOrders: 0, purchasingRecords: 0, returns: 0, bills: 0, demo: /^demo\b/i.test(key),
      };
      entries.set(key, entry);
      return entry;
    };
    function add(name: string | null, field: "purchaseOrders" | "purchasingRecords" | "returns" | "bills", count: number) {
      if (name?.trim()) get(name)[field] += count;
    }
    for (const vendor of vendors) get(vendor.name, vendor);
    for (const row of orders) add(row.supplier, "purchaseOrders", row._count);
    for (const row of records) add(row.supplier, "purchasingRecords", row._count);
    for (const row of returns) add(row.party, "returns", row._count);
    for (const row of bills) add(row.party, "bills", row._count);
    return [...entries.values()].sort((a, b) => Number(a.demo) - Number(b.demo) || a.name.localeCompare(b.name));
  }

  createVendor(dto: CreateVendorDto, files: SupplierFile[] = []) {
    return this.runSerializable(async (tx) => {
      const data = vendorDetails(dto);
      await this.ensureVendorName(tx, data.name);
      return tx.vendor.create({ select: vendorFields, data: {
        ...data, supplies: { create: supplierProducts(dto) ?? [] }, documents: { create: files },
      } });
    });
  }

  updateVendor(id: string, dto: CreateVendorDto, files: SupplierFile[] = []) {
    return this.runSerializable(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id } });
      if (!vendor) throw new NotFoundException("Supplier not found.");
      const data = vendorDetails(dto);
      if (vendor.name.toLowerCase() !== data.name.toLowerCase()) {
        await this.ensureVendorName(tx, data.name, id);
        if (await this.hasSupplierHistory(tx, vendor.name)) {
          throw new ConflictException("This supplier name is used by purchasing or finance records. You can update the other profile fields.");
        }
      }
      const supplies = supplierProducts(dto);
      return tx.vendor.update({ where: { id }, select: vendorFields, data: {
        ...data,
        supplies: supplies ? { deleteMany: {}, create: supplies } : undefined,
        documents: { deleteMany: { id: { in: dto.removeDocumentIds ?? [] } }, create: files },
      } });
    });
  }

  removeVendor(id: string) {
    return this.runSerializable(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id } });
      if (!vendor) throw new NotFoundException("Supplier not found.");
      if (await this.hasSupplierHistory(tx, vendor.name)) {
        throw new ConflictException("This supplier has purchasing or finance history. Set the supplier to Inactive instead.");
      }
      await tx.vendor.delete({ where: { id } });
      return { id };
    });
  }

  private async ensureVendorName(tx: Prisma.TransactionClient, name: string, id?: string) {
    const duplicate = await tx.vendor.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) }, select: { id: true },
    });
    if (duplicate) throw new ConflictException("A supplier with this name already exists.");
  }

  private async hasSupplierHistory(tx: Prisma.TransactionClient, name: string) {
    const match = { equals: name, mode: "insensitive" as const };
    const records = await Promise.all([
      tx.purchaseOrder.findFirst({ where: { supplier: match }, select: { id: true } }),
      tx.purchasingRecord.findFirst({ where: { supplier: match }, select: { id: true } }),
      tx.productReturn.findFirst({ where: { kind: "supplier", party: match }, select: { id: true } }),
      tx.financeDocument.findFirst({ where: { kind: "bill", party: match }, select: { id: true } }),
    ]);
    return records.some(Boolean);
  }

  async changeSupplierCatalogueGroup(group: string, name: string, replacement?: string) {
    if (group !== "brand" && group !== "principal") throw new BadRequestException("Choose a manufacturer or principal.");
    const result = await this.prisma.product.updateMany({
      where: { status: { not: "archived" }, [group]: name.trim() },
      data: { [group]: replacement?.trim() || null },
    });
    if (!result.count) throw new NotFoundException("No products are assigned to this group.");
    return result;
  }

  async overview() {
    const [products, reservedGroups, held] = await Promise.all([
      this.prisma.product.findMany({
        where: { status: { not: "archived" } },
        orderBy: { name: "asc" },
      }),
      this.prisma.orderItem.groupBy({
        by: ["productId"],
        where: { order: { status: { in: ["pending", "confirmed", "packed"] } } },
        _sum: { quantity: true },
      }),
      this.prisma.warehouseArrival.findMany({
        where: { releasedAt: null }, select: { quantity: true, item: { select: { productId: true } } },
      }),
    ]);
    const heldByProduct = new Map<string, number>();
    for (const { item, quantity } of held) {
      heldByProduct.set(item.productId, (heldByProduct.get(item.productId) ?? 0) + quantity);
    }

    const items: StockItem[] = products.map((product) => {
      const reserved = reservedGroups.find((group) => group.productId === product.id)?._sum.quantity ?? 0;
      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        warehouse: product.warehouse,
        onHand: product.stock,
        receivedOnHold: heldByProduct.get(product.id) ?? 0,
        reserved,
        reorderLevel: product.reorderLevel,
        health: stockHealth(product.stock, product.reorderLevel),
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
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);

    return paginate(rows.map(mapMovement), total, page, pageSize);
  }

  async changeMovement(id: string, actor: string, reference?: string) {
    return this.prisma.$transaction(async (tx) => {
      const movement = await tx.inventoryMovement.findUnique({ where: { id }, include: { product: true } });
      if (!movement) throw new NotFoundException("Stock movement not found.");
      if (movement.voidedAt) throw new ConflictException("This stock movement has already been voided.");
      if (movement.type === "out" || movement.reference.startsWith("QC release ") || movement.createdBy === "API" || movement.reference.startsWith("Reversal of movement ")) {
        throw new ConflictException("Manage this movement through its source record.");
      }
      if (reference?.startsWith("Reversal of movement ")) throw new BadRequestException("Choose a different reference.");
      const changed = await tx.inventoryMovement.updateMany({
        where: { id, voidedAt: null, reference: movement.reference },
        data: reference === undefined ? { voidedAt: new Date() } : { reference },
      });
      if (!changed.count) throw new ConflictException("This movement changed. Refresh and try again.");
      const { product } = movement;
      if (reference === undefined) {
        if (product.status === "archived" || product.warehouse !== movement.warehouse) {
          throw new ConflictException("The product is archived or is now in a different warehouse.");
        }
        const stock = product.stock - movement.quantity;
        if (stock < 0 || stock > 2_147_483_647) throw new ConflictException("Reversing this movement would take stock outside the allowed range.");
        const result = await tx.product.updateMany({
          where: { id: product.id, stock: product.stock, warehouse: product.warehouse, status: { not: "archived" } },
          data: { stock },
        });
        if (!result.count) throw new ConflictException("Stock changed. Refresh and try again.");
        await tx.inventoryMovement.create({ data: {
          productId: product.id, type: "adjustment", warehouse: product.warehouse, quantity: -movement.quantity,
          reference: `Reversal of movement ${id}`, createdBy: actor,
        } });
      }
      await tx.activity.create({ data: {
        kind: "stock", title: reference === undefined ? "Stock movement voided" : "Stock movement reference edited",
        detail: reference === undefined ? `${product.name} · ${movement.reference}` : `${product.name} · ${movement.reference} → ${reference}`,
        actor, href: "/inventory?section=stock-movements",
      } });
      return { id };
    });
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
