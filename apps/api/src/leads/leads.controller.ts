import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { CreateLeadDto, UpdateLeadDto } from "./dto/lead.dto";
import { LeadsService, type LeadQuery } from "./leads.service";

@Controller("leads")
export class LeadsController {
  constructor(private readonly leads: LeadsService, private readonly users: UsersService) {}

  @Get()
  findAll(@Query() query: LeadQuery) {
    return this.leads.findAll(query);
  }

  @Get("pipeline")
  pipeline() {
    return this.leads.pipeline();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.leads.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateLeadDto, @CurrentUser() user: SessionUser) {
    const ownerId = dto.ownerId || user.id;
    if (ownerId !== user.id) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(ownerId, true);
    }
    return this.leads.create(dto, user.id, ownerId);
  }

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
