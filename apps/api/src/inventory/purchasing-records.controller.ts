import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { nextPurchaseRequestStatus, purchasingRecordKinds, purchasingStatuses, type PurchasingRecordKind, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

const includePurchaseOrder = { purchaseOrder: { select: { id: true, number: true } } };

class PurchasingRecordDto {
  @IsIn(purchasingRecordKinds)
  kind!: PurchasingRecordKind;

  @Matches(/\S/)
  @MaxLength(200)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  supplier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  reference?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueOn?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  amountCents?: number;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

@Controller("purchasing/records")
export class PurchasingRecordsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.purchasingRecord.findMany({ include: includePurchaseOrder, orderBy: { number: "desc" } });
  }

  @Post()
  async create(@Body() dto: PurchasingRecordDto, @CurrentUser() user: SessionUser) {
    this.authorize(user, dto.kind);
    const status = dto.status ?? purchasingStatuses[dto.kind][0];
    if (dto.kind === "requests" && status !== "Pending Approval") {
      throw new BadRequestException("New purchase requests must start as Waiting for approval.");
    }
    const data = await this.recordData(dto, status);
    if (dto.kind === "rfq" && data.sourceId) {
      const sourceId = data.sourceId;
      return this.prisma.$transaction(async (tx) => {
        const { count } = await tx.purchasingRecord.updateMany({
          where: { id: sourceId, kind: "requests", status: "Approved" },
          data: { status: "Converted to RFQ / PO" },
        });
        if (!count) throw new ConflictException("Only approved purchase requests can be converted to an RFQ.");
        return tx.purchasingRecord.create({
          data: { ...data, createdBy: user.id, createdByName: user.name },
          include: includePurchaseOrder,
        });
      });
    }
    return this.prisma.purchasingRecord.create({
      data: { ...data, createdBy: user.id, createdByName: user.name },
      include: includePurchaseOrder,
    });
  }

  @Patch(":id")
  async edit(@Param("id") id: string, @Body() dto: PurchasingRecordDto, @CurrentUser() user: SessionUser) {
    const existing = await this.prisma.purchasingRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Purchasing record not found.");
    if (dto.kind !== existing.kind) throw new BadRequestException("The purchasing record type cannot change.");
    this.authorize(user, dto.kind, existing.createdBy);
    const status = dto.status ?? existing.status;
    if (dto.kind === "requests" && status !== existing.status &&
      status !== nextPurchaseRequestStatus(existing.status, hasAdminAccess(user.role))) {
      throw new BadRequestException("Choose the next allowed purchase request status.");
    }
    if (dto.kind === "rfq" && (dto.sourceId || null) !== existing.sourceId) {
      throw new BadRequestException("The source purchase request is set when the RFQ is created.");
    }
    const data = await this.recordData(dto, status, existing.status);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.purchasingRecord.updateMany({ where: { id, status: existing.status }, data });
      if (!count) throw new ConflictException("This record changed. Refresh and try again.");
      return tx.purchasingRecord.findUniqueOrThrow({ where: { id }, include: includePurchaseOrder });
    });
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator access is required.");
    try {
      return await this.prisma.$transaction(async (tx) => {
        const record = await tx.purchasingRecord.findUnique({ where: { id } });
        if (!record) throw new NotFoundException("Purchasing record not found.");
        await tx.purchasingRecord.delete({ where: { id } });
        if (record.kind === "rfq" && record.sourceId) {
          const remaining = await tx.purchasingRecord.count({ where: { kind: "rfq", sourceId: record.sourceId } });
          if (!remaining) await tx.purchasingRecord.updateMany({
            where: { id: record.sourceId, status: "Converted to RFQ / PO" },
            data: { status: "Approved" },
          });
        }
        return { id };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new ConflictException("Remove the linked purchase order, RFQ, or supplier quotation before deleting this record.");
      }
      throw error;
    }
  }

  private authorize(user: SessionUser, kind: PurchasingRecordKind, owner = user.id) {
    if (hasAdminAccess(user.role) || (kind === "requests" && user.id === owner)) return;
    throw new ForbiddenException("Administrator access is required.");
  }

  private async recordData(dto: PurchasingRecordDto, status: string, previousStatus?: string) {
    if (status !== previousStatus && !purchasingStatuses[dto.kind].some((allowed) => allowed === status)) {
      throw new BadRequestException("This action is unavailable for the purchasing record. Refresh and try again.");
    }
    const sourceKind = dto.kind === "rfq" ? "requests" : dto.kind === "supplier-quotations" ? "rfq" : null;
    const source = dto.sourceId && sourceKind ? await this.prisma.purchasingRecord.findFirst({
      where: { id: dto.sourceId, kind: sourceKind }, select: { id: true, number: true },
    }) : null;
    if (dto.sourceId && !source) throw new BadRequestException("Choose a valid source record.");
    const supplier = dto.supplier?.trim() || null;
    if (dto.kind === "supplier-quotations" && !supplier) throw new BadRequestException("Enter the supplier name.");
    return {
      kind: dto.kind, subject: dto.subject.trim(), status, supplier,
      sourceId: source?.id ?? null, sourceNumber: source?.number ?? null,
      reference: dto.reference?.trim() || null, dueOn: dto.dueOn || null,
      amountCents: dto.kind === "supplier-quotations" ? dto.amountCents ?? null : null,
      notes: dto.notes?.trim() || null,
    };
  }
}
