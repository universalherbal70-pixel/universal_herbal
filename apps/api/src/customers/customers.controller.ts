import { hasAdminAccess } from "@herbal/types";
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { CustomersService, type CustomerQuery } from "./customers.service";
import { CreateCustomerDto, UpdateCustomerCompanyDto, UpdateCustomerDto } from "./dto/customer.dto";

@Controller("customers")
export class CustomersController {
  constructor(private readonly customers: CustomersService, private readonly users: UsersService) {}

  @Get()
  findAll(@Query() query: CustomerQuery, @CurrentUser() user: SessionUser) {
    return this.customers.findAll(query, hasAdminAccess(user.role));
  }

  @Get("companies")
  listCompanies() {
    return this.customers.listCompanies();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.customers.findOne(id);
  }

  @Get(":id/orders")
  orders(@Param("id") id: string) {
    return this.customers.findOrders(id);
  }

  @Post()
  async create(@Body() dto: CreateCustomerDto, @CurrentUser() user: SessionUser) {
    const ownerId = dto.ownerId || user.id;
    if (ownerId !== user.id) {
      await this.users.requireAdmin(user.id);
      await this.users.findOne(ownerId, true);
    }
    return this.customers.create(dto, user.id, ownerId);
  }

  @Patch("company")
  async updateCompany(@Body() dto: UpdateCustomerCompanyDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.customers.updateCompany(dto);
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.customers.update(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.customers.remove(id);
  }
}
