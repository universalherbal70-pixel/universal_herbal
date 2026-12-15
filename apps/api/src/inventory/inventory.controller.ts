import { FilesInterceptor } from "@nestjs/platform-express";
import { cleanDocumentName, identifyFile } from "../documents/document-files";
import { BadRequestException, Header, StreamableFile, UploadedFiles, UseInterceptors, ValidationPipe, Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { AdjustStockDto, EditStockMovementDto, RenameWarehouseEntryDto, RestockDto, SaveWarehouseConditionDto, SetStockDto, TransferWarehouseStockDto } from "./dto/inventory.dto";
import { InventoryService, type MovementQuery } from "./inventory.service";
import { CreatePurchaseOrderDto } from "./dto/purchase-order.dto";
import { CreateVendorDto, SupplierCatalogueGroupDto } from "./dto/vendor.dto";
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

  @Get("supplier-directory")
  supplierDirectory() {
    return this.inventory.supplierDirectory();
  }

  @Get("vendors/:id/documents/:fileId")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async vendorFile(@Param("id") id: string, @Param("fileId") fileId: string) {
    const file = await this.inventory.vendorDocument(id, fileId);
    return new StreamableFile(file.content, {
      type: file.mime, disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
    });
  }

  @Post("supplier-profile")
  @UseInterceptors(FilesInterceptor("documents", 12, { limits: { fileSize: 10 * 1024 * 1024, fields: 3, fieldSize: 128 * 1024 } }))
  async saveSupplier(@CurrentUser() user: SessionUser, @Body("profile") profile: string, @Body("vendorId") id: string | undefined,
    @Body("kinds") kinds: string, @UploadedFiles() uploads: { originalname: string; buffer: Buffer }[] = []) {
    await this.users.requireAdmin(user.id);
    let data: unknown;
    let categories: unknown;
    try { data = JSON.parse(profile); categories = JSON.parse(kinds); }
    catch { throw new BadRequestException("Invalid supplier profile."); }
    if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(categories) ||
        categories.length !== uploads.length || categories.some(kind => !["SDS", "TDS", "COA"].includes(kind))) {
      throw new BadRequestException("Check the supplier details and document types.");
    }
    if (uploads.reduce((total, file) => total + file.buffer.length, 0) > 10 * 1024 * 1024) {
      throw new BadRequestException("Supplier documents must total 10 MB or less.");
    }
    const dto: CreateVendorDto = await new ValidationPipe({ transform: true, whitelist: true }).transform(data, {
      type: "body", metatype: CreateVendorDto,
    });
    const files = uploads.map((file, index) => {
      const name = cleanDocumentName(file.originalname);
      const mime = identifyFile(name, file.buffer);
      if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) {
        throw new BadRequestException("Upload PDF, JPG, PNG or WebP supplier documents.");
      }
      return { kind: categories[index], name, mime, content: new Uint8Array(file.buffer) };
    });
    return id ? this.inventory.updateVendor(id, dto, files) : this.inventory.createVendor(dto, files);
  }

  @Post("vendors")
  async createVendor(@Body() dto: CreateVendorDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.createVendor(dto);
  }

  @Patch("vendors/:id")
  async updateVendor(@Param("id") id: string, @Body() dto: CreateVendorDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.updateVendor(id, dto);
  }

  @Delete("vendors/:id")
  async removeVendor(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.removeVendor(id);
  }

  @Patch("supplier-catalogue-groups/:group")
  async editSupplierCatalogueGroup(@Param("group") group: string, @Body() dto: SupplierCatalogueGroupDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeSupplierCatalogueGroup(group, dto.name, dto.replacement);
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

  @Post("purchase-orders/from-quotation/:id")
  async createPurchaseOrderFromQuotation(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.purchaseOrders.createFromQuotation(id);
  }

  @Patch("purchase-orders/:id")
  async updatePurchaseOrder(@Param("id") id: string, @Body() dto: CreatePurchaseOrderDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.purchaseOrders.update(id, dto);
  }

  @Delete("purchase-orders/:id")
  async deletePurchaseOrder(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.purchaseOrders.remove(id);
  }

  @Get()
  overview() {
    return this.inventory.overview();
  }

  @Get("movements")
  movements(@Query() query: MovementQuery) {
    return this.inventory.movements(query);
  }

  @Patch("movements/:id")
  async editMovement(@Param("id") id: string, @Body() dto: EditStockMovementDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeMovement(id, user.name, dto.reference);
  }

  @Delete("movements/:id")
  async voidMovement(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeMovement(id, user.name);
  }

  @Get("warehouse-transfers")
  warehouseTransfers() {
    return this.inventory.warehouseTransfers();
  }

  @Patch("warehouse-transfers/:id")
  async editWarehouseTransfer(@Param("id") id: string, @Body() dto: EditStockMovementDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeWarehouseTransfer(id, user.name, dto.reference);
  }

  @Delete("warehouse-transfers/:id")
  async voidWarehouseTransfer(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeWarehouseTransfer(id, user.name);
  }

  @Get("warehouse-directory")
  warehouseDirectory() {
    return this.inventory.warehouseDirectory();
  }

  @Post("warehouse-directory")
  async createWarehouse(@Body() dto: RenameWarehouseEntryDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.createWarehouse(dto.label);
  }

  @Patch("warehouse-directory/:scope/:name")
  async renameWarehouseEntry(@Param("scope") scope: string, @Param("name") name: string,
    @Body() dto: RenameWarehouseEntryDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeWarehouseEntry(scope, name, dto.label);
  }

  @Delete("warehouse-directory/:scope/:name")
  async archiveWarehouseEntry(@Param("scope") scope: string, @Param("name") name: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.changeWarehouseEntry(scope, name);
  }

  @Post("warehouse-transfers")
  async transferWarehouseStock(@Body() dto: TransferWarehouseStockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.transferWarehouseStock(dto, user.name);
  }

  @Get("warehouse-conditions")
  warehouseConditions() {
    return this.inventory.warehouseConditions();
  }

  @Delete("warehouse-conditions/:location")
  async deleteWarehouseCondition(@Param("location") location: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.removeWarehouseCondition(location);
  }

  @Post("warehouse-conditions")
  async saveWarehouseCondition(@Body() dto: SaveWarehouseConditionDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.saveWarehouseCondition(dto, user.name);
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
