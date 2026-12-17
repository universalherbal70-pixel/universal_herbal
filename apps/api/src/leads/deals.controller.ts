import { SalesCrmWrite } from "../common/sales-crm-write";
import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { ForecastQueryDto } from "./dto/forecast-target.dto";
import { CreateLeadDto } from "./dto/lead.dto";
import { ForecastService } from "./forecast.service";
import { dealStageIds, LeadsService, type LeadQuery } from "./leads.service";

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

  @SalesCrmWrite()
  @Post()
  async create(@Body() dto: CreateLeadDto, @CurrentUser() user: SessionUser) {
    if (!dto.stage || !dealStageIds.includes(dto.stage)) throw new BadRequestException("Choose a deal stage.");
    const ownerId = dto.ownerId || user.id;
    if (ownerId !== user.id) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(ownerId, true);
    }
    return this.leads.create(dto, user.id, ownerId, true);
  }

  @SalesCrmWrite()
  @Patch(":id/stage")
  async move(@Param("id") id: string, @Body() dto: MoveDealDto) {
    return this.leads.update(id, { stage: dto.stage }, true);
  }

  @Patch(":id/value")
  updateValue(@Param("id") id: string, @Body() dto: UpdateDealValueDto) {
    return this.leads.update(id, dto, true);
  }

  @SalesCrmWrite()
  @Post(":id/notes")
  addNote(@Param("id") id: string, @Body() dto: AddDealNoteDto) {
    return this.leads.addDealNote(id, dto.note.trim());
  }
}
