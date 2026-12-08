import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { purchasingRecordKinds, purchasingStatuses, type PurchasingRecordKind, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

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

  @IsString()
  @MaxLength(30)
  status!: string;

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
    return this.prisma.purchasingRecord.findMany({ orderBy: { number: "desc" } });
  }

  @Post()
  async create(@Body() dto: PurchasingRecordDto, @CurrentUser() user: SessionUser) {
    this.authorize(user, dto.kind);
    return this.prisma.purchasingRecord.create({
      data: { ...await this.recordData(dto), createdBy: user.id, createdByName: user.name },
    });
  }

  @Patch(":id")
  async edit(@Param("id") id: string, @Body() dto: PurchasingRecordDto, @CurrentUser() user: SessionUser) {
    const existing = await this.prisma.purchasingRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Purchasing record not found.");
    if (dto.kind !== existing.kind) throw new BadRequestException("The purchasing record type cannot change.");
    this.authorize(user, dto.kind, existing.createdBy);
    return this.prisma.purchasingRecord.update({ where: { id }, data: await this.recordData(dto) });
  }

  private authorize(user: SessionUser, kind: PurchasingRecordKind, owner = user.id) {
    if (user.role === "admin" || (kind === "requests" && user.id === owner)) return;
    throw new ForbiddenException("Administrator access is required.");
  }

  private async recordData(dto: PurchasingRecordDto) {
    if (!purchasingStatuses[dto.kind].some((status) => status === dto.status)) {
      throw new BadRequestException("Choose a status for this purchasing record.");
    }
    const sourceKind = dto.kind === "rfq" ? "requests" : dto.kind === "supplier-quotations" ? "rfq" : null;
    const source = dto.sourceId && sourceKind ? await this.prisma.purchasingRecord.findFirst({
      where: { id: dto.sourceId, kind: sourceKind }, select: { id: true, number: true },
    }) : null;
    if (dto.sourceId && !source) throw new BadRequestException("Choose a valid source record.");
    const supplier = dto.supplier?.trim() || null;
    if (dto.kind === "supplier-quotations" && !supplier) throw new BadRequestException("Enter the supplier name.");
    return {
      kind: dto.kind, subject: dto.subject.trim(), status: dto.status, supplier,
      sourceId: source?.id ?? null, sourceNumber: source?.number ?? null,
      reference: dto.reference?.trim() || null, dueOn: dto.dueOn || null,
      amountCents: dto.kind === "supplier-quotations" ? dto.amountCents ?? null : null,
      notes: dto.notes?.trim() || null,
    };
  }
}
