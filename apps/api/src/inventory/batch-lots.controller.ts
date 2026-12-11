import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma, type BatchLot } from "@prisma/client";
import { Transform } from "class-transformer";
import { IsISO8601, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import type { BatchActivity, BatchEntry, BatchIdentity, BatchOverview, SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

class BatchIdentityDto implements BatchIdentity {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  productId!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  batchNumber!: string;
}

class BatchDetailsDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  expiresOn?: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  retestOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

class CreateBatchDto extends BatchDetailsDto implements BatchIdentityDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  productId!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  batchNumber!: string;
}

function admin(user: SessionUser) {
  if (user.role !== "admin") throw new ForbiddenException("Administrator access is required.");
}

function details(dto: BatchDetailsDto) {
  return { expiresOn: dto.expiresOn ?? null, retestOn: dto.retestOn ?? null, notes: dto.notes?.trim() || null };
}

function batchKey({ productId, batchNumber }: BatchIdentity) {
  return JSON.stringify([productId, batchNumber]);
}

const businessDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata",
});

@Controller("inventory/batches")
export class BatchLotsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async overview(): Promise<BatchOverview> {
    const [registry, products, samples, returns] = await Promise.all([
      this.prisma.batchLot.findMany(),
      this.prisma.product.findMany({ where: { status: { not: "archived" }, lotNumber: { not: null } },
        select: { id: true, name: true, sku: true, lotNumber: true, warehouse: true } }),
      this.prisma.sampleRequest.findMany({ where: { batchNumber: { not: null } },
        select: { id: true, productId: true, productName: true, productSku: true, batchNumber: true, number: true, requestedOn: true, trialStatus: true } }),
      this.prisma.productReturnLine.findMany({
        select: { id: true, productId: true, productName: true, sku: true, batch: true,
          productReturn: { select: { number: true, kind: true, returnedOn: true, stockStatus: true } } },
      }),
    ]);
    const now = businessDate.format(new Date());
    const soon = new Date(Date.parse(`${now}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
    const activity: BatchActivity[] = [];
    const batches = new Map<string, BatchEntry>();
    const archived = new Set<string>();
    for (const registered of registry) {
      const key = batchKey(registered);
      if (registered.archivedAt) { archived.add(key); continue; }
      const date = registered.expiresOn;
      batches.set(key, {
        id: registered.id, productId: registered.productId, batchNumber: registered.batchNumber,
        productName: registered.productName, sku: registered.sku, warehouse: null, sources: [],
        expiresOn: date, retestOn: registered.retestOn, notes: registered.notes,
        expiryStatus: !date ? "no-date" : date < now ? "expired" : date <= soon ? "due-soon" : "current",
        retestDue: Boolean(registered.retestOn && registered.retestOn <= now),
      });
    }

    function add(event: BatchActivity, warehouse?: string) {
      if (!event.batchNumber) return;
      activity.push(event);
      const key = batchKey(event);
      if (archived.has(key)) return;
      const batch = batches.get(key) ?? {
        id: null, productId: event.productId, batchNumber: event.batchNumber,
        productName: event.productName, sku: event.sku, warehouse: null, sources: [],
        expiresOn: null, retestOn: null, notes: null, expiryStatus: "no-date" as const, retestDue: false,
      };
      if (!batch.sources.includes(event.source)) batch.sources.push(event.source);
      if (warehouse) {
        batch.warehouse = warehouse;
        batch.productName = event.productName;
        batch.sku = event.sku;
      }
      batches.set(key, batch);
    }

    for (const product of products) add({
      id: `product-${product.id}`, productId: product.id, productName: product.name, sku: product.sku,
      batchNumber: product.lotNumber?.trim() ?? "", source: "Catalogue lot", reference: null, occurredOn: null, status: null,
    }, product.warehouse);
    for (const item of samples) add({
      id: `sample-${item.id}`, productId: item.productId, productName: item.productName, sku: item.productSku,
      batchNumber: item.batchNumber?.trim() ?? "", source: "Sample request", reference: `SMP-${String(item.number).padStart(4, "0")}`,
      occurredOn: item.requestedOn, status: item.trialStatus,
    });
    for (const item of returns) add({
      id: `return-${item.id}`, productId: item.productId, productName: item.productName, sku: item.sku,
      batchNumber: item.batch.trim(), source: item.productReturn.kind === "supplier" ? "Supplier return" : "Customer return",
      reference: `RET-${String(item.productReturn.number).padStart(3, "0")}`,
      occurredOn: item.productReturn.returnedOn, status: item.productReturn.stockStatus,
    });

    return {
      batches: [...batches.values()].sort((a, b) => a.productName.localeCompare(b.productName) || a.batchNumber.localeCompare(b.batchNumber)),
      activity: activity.sort((a, b) => (b.occurredOn ?? "").localeCompare(a.occurredOn ?? "") || a.id.localeCompare(b.id)),
    };
  }

  @Post()
  async create(@Body() dto: CreateBatchDto, @CurrentUser() user: SessionUser) {
    admin(user);
    const identity = { productId: dto.productId, batchNumber: dto.batchNumber.trim() };
    const existing = await this.prisma.batchLot.findUnique({ where: { productId_batchNumber: identity } });
    if (existing && !existing.archivedAt) throw new ConflictException("This product and batch are already registered.");
    const product = await this.prisma.product.findFirst({
      where: { id: identity.productId, status: { not: "archived" } }, select: { name: true, sku: true },
    });
    const snapshot = product ? { productName: product.name, sku: product.sku } : await this.observed(identity);
    if (!snapshot) throw new BadRequestException("Choose an available product or an existing CRM batch.");
    const values = { ...details(dto), ...snapshot };
    try {
      if (existing) {
        const [restored] = await this.prisma.batchLot.updateManyAndReturn({
          where: { id: existing.id, archivedAt: { not: null } }, data: { ...values, archivedAt: null },
        });
        if (!restored) throw new ConflictException("This product and batch are already registered.");
        return restored;
      }
      return await this.prisma.batchLot.create({ data: { ...identity, ...values } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("This batch was changed. Refresh and try again.");
      }
      throw error;
    }
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: BatchDetailsDto, @CurrentUser() user: SessionUser) {
    admin(user);
    const [updated] = await this.prisma.batchLot.updateManyAndReturn({ where: { id, archivedAt: null }, data: details(dto) });
    if (!updated) throw new NotFoundException("Batch not found in the register.");
    return updated;
  }

  @Delete()
  async archive(@Body() dto: BatchIdentityDto, @CurrentUser() user: SessionUser) {
    admin(user);
    const identity = { productId: dto.productId, batchNumber: dto.batchNumber.trim() };
    const where = { productId_batchNumber: identity };
    const existing = await this.prisma.batchLot.findUnique({ where });
    const observed = existing ?? await this.observed(identity);
    if (!observed) throw new NotFoundException("Batch not found.");
    const { productName, sku } = observed;
    const archivedAt = new Date();
    await this.prisma.batchLot.upsert({ where, create: { ...identity, productName, sku, archivedAt }, update: { archivedAt } });
    return identity;
  }

  private async observed({ productId, batchNumber }: BatchIdentity): Promise<Pick<BatchLot, "productName" | "sku"> | null> {
    const [product, samples, returns] = await Promise.all([
      this.prisma.product.findFirst({ where: { id: productId, status: { not: "archived" } }, select: { name: true, sku: true, lotNumber: true } }),
      this.prisma.sampleRequest.findMany({ where: { productId, batchNumber: { not: null } },
        select: { productName: true, productSku: true, batchNumber: true }, orderBy: { number: "desc" } }),
      this.prisma.productReturnLine.findMany({ where: { productId }, select: { productName: true, sku: true, batch: true } }),
    ]);
    if (product?.lotNumber?.trim() === batchNumber) return { productName: product.name, sku: product.sku };
    const sample = samples.find((item) => item.batchNumber?.trim() === batchNumber);
    if (sample) return { productName: sample.productName, sku: sample.productSku };
    const returned = returns.find((item) => item.batch.trim() === batchNumber);
    return returned ? { productName: returned.productName, sku: returned.sku } : null;
  }
}
