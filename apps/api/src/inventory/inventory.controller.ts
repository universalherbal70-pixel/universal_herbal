import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { AdjustStockDto, RestockDto, SetStockDto } from "./dto/inventory.dto";
import { InventoryService, type MovementQuery } from "./inventory.service";
import { CreatePurchaseOrderDto } from "./dto/purchase-order.dto";
import { CreateVendorDto } from "./dto/vendor.dto";
import { PurchaseOrdersService } from "./purchase-orders.service";
import { CreateInvoiceDto } from "./dto/invoice.dto";
import { InvoicesService } from "./invoices.service";

@Controller("inventory")
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly users: UsersService,
    private readonly purchaseOrders: PurchaseOrdersService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get("invoices/options")
  invoiceOptions() {
    return this.invoices.options();
  }

  @Get("invoices")
  listInvoices() {
    return this.invoices.list();
  }

  @Post("invoices")
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser() user: SessionUser) {
    return this.invoices.create(dto, user.name);
  }

  @Get("vendors")
  listVendors() {
    return this.inventory.listVendors();
  }

  @Post("vendors")
  async createVendor(@Body() dto: CreateVendorDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.createVendor(dto);
  }

  @Get("purchase-orders")
  listPurchaseOrders() {
    return this.purchaseOrders.list();
  }

  @Post("purchase-orders")
  async createPurchaseOrder(@Body() dto: CreatePurchaseOrderDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.purchaseOrders.create(dto);
  }

  @Get()
  overview() {
    return this.inventory.overview();
  }

  @Get("movements")
  movements(@Query() query: MovementQuery) {
    return this.inventory.movements(query);
  }

  @Post("restock")
  async restock(@Body() dto: RestockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.restock(dto, user.name);
  }

  @Post("adjust")
  async adjust(@Body() dto: AdjustStockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.adjust(dto, user.name);
  }

  @Patch(":id/stock")
  async setStock(@Param("id") id: string, @Body() dto: SetStockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.setStock(id, dto, user.name);
  }
}
