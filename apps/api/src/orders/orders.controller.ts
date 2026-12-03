import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { CreateOrderDto, OrderQuoteDto, UpdateOrderDto, UpdateOrderStatusDto } from "./dto/order.dto";
import { OrdersService, type OrderQuery } from "./orders.service";

@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService, private readonly users: UsersService) {}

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

  @Post("quote")
  quote(@Body() dto: OrderQuoteDto) {
    return this.orders.quote(dto);
  }

  @Post()
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: SessionUser) {
    return this.orders.create(dto, user.id);
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateOrderDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.orders.update(id, dto);
  }

  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.orders.update(id, { status: dto.status, note: dto.note });
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.orders.remove(id);
  }
}
