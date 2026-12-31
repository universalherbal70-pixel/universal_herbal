import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { qualityRecordKinds, qualityRecordStatuses, type QualityRecordInput, type QualityRecordKind, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

class QualityRecordDto implements QualityRecordInput {
  @IsIn(qualityRecordKinds)
  kind!: QualityRecordKind;

  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  productId!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MaxLength(30)
  status!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  checkedOn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  batch?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  correctiveAction?: string;
}

function requireAdmin(user: SessionUser) {
  if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator access is required.");
}

const purchaseSource = {
  arrival: { select: { warehouse: true, quantity: true, releasedAt: true, lot: { select: { expiresOn: true, retestOn: true } } } },
  purchaseItem: { select: { order: { select: { id: true, number: true, supplier: true } } } },
} as const;

@Controller("quality/records")
export class QualityRecordsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.qualityRecord.findMany({ where: { OR: [{ purchaseItemId: null }, { arrival: { is: { lotId: { not: null } } } }] }, include: purchaseSource, orderBy: [{ checkedOn: "desc" }, { number: "desc" }] });
  }

  @Post()
  async create(@Body() input: QualityRecordDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.prisma.qualityRecord.create({ data: { ...await this.fields(input), recordedBy: user.name } });
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() input: QualityRecordDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    const existing = await this.prisma.qualityRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Quality record not found.");
    if (input.kind !== existing.kind) throw new BadRequestException("The quality record type cannot change.");
    if (existing.purchaseItemId) {
      if (input.productId !== existing.productId || input.reference !== existing.reference) {
        throw new BadRequestException("The product and GRN reference are fixed for a purchase inspection.");
      }
      if (input.status !== "Pending" && !input.batch?.trim()) throw new BadRequestException("Enter the inspected batch.");
    }
    const data = { ...await this.fields(input, existing), recordedBy: user.name };
    if (existing.purchaseItemId) {
      if (!existing.batch || existing.batch !== data.batch) throw new ConflictException("Assign the batch in Batches & Expiry first.");
      return this.prisma.$transaction(async tx => {
        const arrival = await tx.warehouseArrival.findUnique({ where: { inspectionId: id }, include: { lot: true } });
        if (!arrival?.lot || arrival.lot.batchNumber !== data.batch) throw new ConflictException("Complete the warehouse batch assignment first.");
        if (arrival.releasedAt) throw new ConflictException("This receipt has already been released to stock.");
        if (data.status === "Passed") {
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
          if (arrival.lot.archivedAt || (!arrival.lot.expiresOn && !arrival.lot.retestOn) ||
              (arrival.lot.expiresOn && arrival.lot.expiresOn < today) || (arrival.lot.retestOn && arrival.lot.retestOn <= today)) {
            throw new ConflictException("Review the expiry or retest date in Batches & Expiry before releasing stock.");
          }
          const released = await tx.warehouseArrival.updateMany({ where: { id: arrival.id, releasedAt: null }, data: { releasedAt: new Date() } });
          if (!released.count) throw new ConflictException("This receipt has already been released.");
          const changed = await tx.product.updateMany({ where: {
            id: existing.productId, warehouse: arrival.warehouse, status: { not: "archived" }, stock: { lte: 2147483647 - arrival.quantity },
          }, data: { stock: { increment: arrival.quantity } } });
          if (!changed.count) throw new ConflictException("Check the product status, stock limit and receiving warehouse before release.");
          await tx.inventoryMovement.create({ data: {
            productId: existing.productId, quantity: arrival.quantity, type: "in", warehouse: arrival.warehouse,
            reference: "QC release " + existing.reference + " / " + data.batch + " / QC-" + existing.number, createdBy: user.name,
          } });
        }
        return tx.qualityRecord.update({ where: { id }, data, include: purchaseSource });
      }, { isolationLevel: "Serializable" });
    }
    const [updated] = await this.prisma.qualityRecord.updateManyAndReturn({ where: { id }, data, include: purchaseSource });
    if (!updated) throw new NotFoundException("Quality record not found.");
    return updated;
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    const { count } = await this.prisma.qualityRecord.deleteMany({ where: { id, purchaseItemId: null } });
    if (!count) throw new NotFoundException("Quality record not found.");
    return { id };
  }

  private async fields(input: QualityRecordDto, existing?: { productId: string; productName: string; sku: string }) {
    if (!qualityRecordStatuses[input.kind]?.some((status) => status === input.status)) {
      throw new BadRequestException("Choose a status for this quality record.");
    }
    const product = await this.prisma.product.findUnique({
      where: { id: input.productId }, select: { name: true, sku: true, status: true },
    });
    const snapshot = product && product.status !== "archived" ? { productName: product.name, sku: product.sku }
      : existing?.productId === input.productId ? { productName: existing.productName, sku: existing.sku } : null;
    if (!snapshot) throw new BadRequestException("Select an available catalogue product.");
    return {
      kind: input.kind, productId: input.productId, ...snapshot, subject: input.subject.trim(),
      status: input.status, checkedOn: input.checkedOn,
      batch: input.batch?.trim() || null, reference: input.reference?.trim() || null,
      notes: input.notes?.trim() || null, correctiveAction: input.correctiveAction?.trim() || null,
    };
  }
}
