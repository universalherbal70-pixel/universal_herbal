import { SalesCrmWrite } from "../common/sales-crm-write";
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { IsString, Matches, MaxLength } from "class-validator";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { CreateProductDto, UpdateProductDto } from "./dto/product.dto";
import { ProductsService, type ProductQuery } from "./products.service";

class RenameCategoryDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  label!: string;
}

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

  @SalesCrmWrite()
  @Post()
  async create(@Body() dto: CreateProductDto, @CurrentUser() user: SessionUser) {
    if (user.role !== "sales") await this.users.requireAdmin(user.id);
    return this.products.create(user.role === "sales" ? { ...dto, sku: dto.sku.trim().toUpperCase() } : dto);
  }

  @Get("categories/settings")
  categorySettings() {
    return this.products.categorySettings();
  }

  @Post("categories")
  async createCategory(@Body() dto: RenameCategoryDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.products.createCategory(dto.label.trim());
  }

  @Patch("categories/:id")
  async renameCategory(@Param("id") id: string, @Body() dto: RenameCategoryDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.products.renameCategory(id, dto.label.trim());
  }

  @Delete("categories/:id")
  async archiveCategory(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.products.archiveCategory(id);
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
