import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { CreateProductDto, UpdateProductDto } from "./dto/product.dto";
import { ProductsService, type ProductQuery } from "./products.service";

@Controller("products")
export class ProductsController {
  constructor(private readonly products: ProductsService, private readonly users: UsersService) {}

  @Get()
  findAll(@Query() query: ProductQuery) {
    return this.products.findAll(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.products.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateProductDto, @CurrentUser() user: SessionUser) {
    if (user.role !== "sales") await this.users.requireAdmin(user.id);
    return this.products.create(user.role === "sales" ? { ...dto, sku: dto.sku.trim().toUpperCase() } : dto);
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.products.update(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.products.remove(id);
  }
}
