import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { Type } from "class-transformer";
import { IsArray, ValidateNested, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { ForecastQueryDto } from "./dto/forecast-target.dto";
import { CreateLeadDto } from "./dto/lead.dto";
import { ForecastService } from "./forecast.service";
import { dealStageIds, LeadsService, type LeadQuery } from "./leads.service";

class DealLineDto {
  @IsString() @Matches(/\S/) @MaxLength(120)
  productId!: string;

  @IsInt() @Min(1) @Max(2147483647)
  quantity!: number;
}

class CreateDealDto extends CreateLeadDto {
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => DealLineDto)
  lineItems?: DealLineDto[];

  @IsOptional() @IsString() @Matches(/\S/) @MaxLength(128)
  contactId?: string;

  @IsOptional() @IsString() @Matches(/\S/) @MaxLength(128)
  companyId?: string;
}

class DealAssociationDto {
  @IsIn(["lead", "deal"])
  source!: "lead" | "deal";

  @IsIn(["contact", "company"])
  kind!: "contact" | "company";

  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  recordId!: string;
}

class MoveDealDto {
  @IsIn(dealStageIds)
  stage!: CreateLeadDto["stage"];
}

class AddDealNoteDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  note!: string;
}

class UpdateDealValueDto {
  @IsInt()
  @Min(0)
  @Max(2147483647)
  value!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  probability?: number | null;
}

@Controller("deals")
export class DealsController {
  constructor(
    private readonly leads: LeadsService,
    private readonly users: UsersService,
    private readonly forecasts: ForecastService,
  ) {}

  @Get()
  list(@Query() query: LeadQuery) {
    return this.leads.findAll(query, true);
  }

  @Get("forecast")
  forecast(@Query() query: ForecastQueryDto) {
    return this.forecasts.get(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.leads.findOne(id, true);
  }

  @Post()
  async create(@Body() dto: CreateDealDto, @CurrentUser() user: SessionUser) {
    if (!dto.stage || !dealStageIds.includes(dto.stage)) throw new BadRequestException("Choose a deal stage.");
    const ownerId = dto.ownerId || user.id;
    if (ownerId !== user.id) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(ownerId, true);
    }
    return this.leads.create(dto, user.id, ownerId, true, { contactId: dto.contactId, companyId: dto.companyId, lineItems: dto.lineItems });
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.leads.removeDeal(id);
  }

  @Patch(":id")
  async edit(@Param("id") id: string, @Body() dto: CreateLeadDto, @CurrentUser() user: SessionUser) {
    if (dto.ownerId) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(dto.ownerId, true);
    }
    const { name, company, source, stage, value, probability, expectedCloseAt, notes, ownerId, details } = dto;
    return this.leads.update(id, {
      name, company, source, stage, value, probability, expectedCloseAt, notes,
      ownerId: ownerId || undefined, details: details?.deal ? { deal: details.deal } : undefined,
    }, true, user);
  }

  @Patch(":id/stage")
  async move(@Param("id") id: string, @Body() dto: MoveDealDto, @CurrentUser() user: SessionUser) {
    return this.leads.update(id, { stage: dto.stage }, true, user);
  }

  @Post(":id/associations")
  async associate(@Param("id") id: string, @Body() dto: DealAssociationDto, @CurrentUser() user: SessionUser) {
    if (dto.source === "lead") await this.users.requireAdmin(user.id);
    return this.leads.associate(id, dto.source, dto.kind, dto.recordId);
  }

  @Patch(":id/value")
  updateValue(@Param("id") id: string, @Body() dto: UpdateDealValueDto) {
    return this.leads.update(id, dto, true);
  }

  @Post(":id/notes")
  addNote(@Param("id") id: string, @Body() dto: AddDealNoteDto) {
    return this.leads.addDealNote(id, dto.note.trim());
  }
}
