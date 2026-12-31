import { hasAdminAccess } from "@herbal/types";
import { Body, Controller, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength } from "class-validator";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

class JobWorkDispatchDto {
  @IsUUID()
  id!: string;

  @Matches(/\S/)
  @MaxLength(160)
  processor!: string;

  @Matches(/\S/)
  @MaxLength(200)
  material!: string;

  @Matches(/\S/)
  @MaxLength(80)
  quantity!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dispatchedOn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  tracking?: string;
}

@Controller("logistics/job-work")
class LogisticsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.jobWorkDispatch.findMany({ orderBy: [{ dispatchedOn: "desc" }, { number: "desc" }] });
  }

  @Post()
  create(@Body() input: JobWorkDispatchDto, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException();
    return this.prisma.jobWorkDispatch.upsert({
      where: { id: input.id },
      update: {},
      create: {
        id: input.id, createdBy: user.id, processor: input.processor.trim(), material: input.material.trim(),
        quantity: input.quantity.trim(), dispatchedOn: input.dispatchedOn,
        courier: input.courier?.trim() || null, tracking: input.tracking?.trim() || null,
      },
    });
  }

  @Patch(":id/received")
  async receive(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException();
    await this.prisma.jobWorkDispatch.updateMany({ where: { id, receivedAt: null }, data: { receivedAt: new Date() } });
    const record = await this.prisma.jobWorkDispatch.findUnique({ where: { id } });
    if (!record) throw new NotFoundException("Job work dispatch not found.");
    return record;
  }
}

@Module({ controllers: [LogisticsController] })
export class LogisticsModule {}
