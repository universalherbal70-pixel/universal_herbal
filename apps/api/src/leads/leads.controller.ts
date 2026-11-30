import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { CreateLeadDto, UpdateLeadDto } from "./dto/lead.dto";
import { LeadsService, type LeadQuery } from "./leads.service";

@Controller("leads")
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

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
  create(@Body() dto: CreateLeadDto, @CurrentUser() user: SessionUser) {
    return this.leads.create(dto, user.id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateLeadDto) {
    return this.leads.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.leads.remove(id);
  }
}
