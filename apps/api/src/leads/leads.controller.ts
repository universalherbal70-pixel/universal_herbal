import { SalesCrmWrite } from "../common/sales-crm-write";
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { ForecastTargetQueryDto, SaveForecastTargetDto } from "./dto/forecast-target.dto";
import { CreateLeadDto, UpdateLeadDto } from "./dto/lead.dto";
import { LeadsService, type LeadQuery } from "./leads.service";
import { ConvertLeadDto } from "./dto/convert-lead.dto";

@Controller("leads")
export class LeadsController {
  constructor(private readonly leads: LeadsService, private readonly users: UsersService) {}

  @Get()
  findAll(@Query() query: LeadQuery) {
    return this.leads.findAll(query);
  }

  @Get("deals")
  findDeals(@Query() query: LeadQuery) {
    return this.leads.findAll(query, true);
  }

  @Get("pipeline")
  pipeline() {
    return this.leads.pipeline();
  }

  @Get("forecast-targets")
  forecastTargets(@Query() query: ForecastTargetQueryDto) {
    return this.leads.forecastTargets(query);
  }

  @Put("forecast-targets")
  async saveForecastTarget(@Body() dto: SaveForecastTargetDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    if (dto.ownerId) await this.users.findOne(dto.ownerId);
    return this.leads.saveForecastTarget(dto);
  }

  @SalesCrmWrite()
  @Post(":id/convert")
  async convert(@Param("id") id: string, @Body() dto: ConvertLeadDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    if (dto.account?.ownerId) await this.users.findOne(dto.account.ownerId, true);
    return this.leads.convert(id, dto, user.id);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.leads.findOne(id);
  }

  @Get(":id/inventory")
  inventoryStatus(@Param("id") id: string) {
    return this.leads.inventoryStatus(id);
  }

  @SalesCrmWrite()
  @Post()
  async create(@Body() dto: CreateLeadDto, @CurrentUser() user: SessionUser) {
    const ownerId = dto.ownerId || user.id;
    if (ownerId !== user.id) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(ownerId, true);
    }
    return this.leads.create(dto, user.id, ownerId);
  }

  @SalesCrmWrite()
  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateLeadDto, @CurrentUser() user: SessionUser) {
    const changesDetails = Object.entries(dto).some(([field, value]) =>
      value !== undefined && field !== "stage" && field !== "notes" && !(field === "probability" && dto.stage),
    );
    if (changesDetails) await this.users.requireAdmin(user.id);
    return this.leads.update(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.leads.remove(id);
  }
}
