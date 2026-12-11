import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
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
  if (user.role !== "admin") throw new ForbiddenException("Administrator access is required.");
}

@Controller("quality/records")
export class QualityRecordsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.qualityRecord.findMany({ orderBy: [{ checkedOn: "desc" }, { number: "desc" }] });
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
    const data = await this.fields(input, existing);
    const [updated] = await this.prisma.qualityRecord.updateManyAndReturn({ where: { id }, data });
    if (!updated) throw new NotFoundException("Quality record not found.");
    return updated;
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    const { count } = await this.prisma.qualityRecord.deleteMany({ where: { id } });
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
