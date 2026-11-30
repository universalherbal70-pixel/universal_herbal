import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { CreateOrderDto, UpdateOrderDto, UpdateOrderStatusDto } from "./dto/order.dto";
import { OrdersService, type OrderQuery } from "./orders.service";

@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  findAll(@Query() query: OrderQuery) {
    return this.orders.findAll(query);
  }

  @Get("summary")
  summary() {
    return this.orders.summary();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.orders.findOne(id);
  }

  @Get(":id/timeline")
  timeline(@Param("id") id: string) {
    return this.orders.timeline(id);
  }

  @Post()
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: SessionUser) {
    return this.orders.create(dto, user.id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateOrderDto) {
    return this.orders.update(id, dto);
  }

  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.orders.update(id, { status: dto.status, note: dto.note });
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.orders.remove(id);
  }
}
