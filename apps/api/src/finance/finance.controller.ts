import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Param, Patch, Post, StreamableFile, UploadedFile, UseInterceptors, ValidationPipe } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { identifyFile } from "../documents/document-files";
import { CreateFinanceDraftDto, FinanceDraftDto, GoodsReceiptDetailsDto, GoodsReceiptDto, RecordFinanceCreditDto, RecordFinancePaymentDto } from "./finance.dto";
import { FinanceService } from "./finance.service";

function requireAdmin(user: SessionUser) {
  if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator access is required.");
}

@Controller("finance")
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get()
  overview(@CurrentUser() user: SessionUser) {
    return this.finance.overview(hasAdminAccess(user.role));
  }

  @Post("purchase-orders/:id/approve")
  approve(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.approvePurchaseOrder(id, user);
  }

  @Delete("purchase-orders/:id/approve")
  revokeApproval(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.revokePurchaseApproval(id);
  }

  @Post("purchase-orders/:id/shipment/:action")
  @UseInterceptors(FileInterceptor("document", { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 6, fieldSize: 2048 } }))
  async shipment(@Param("id") id: string, @Param("action") action: string,
    @Body() body: Record<string, unknown>, @UploadedFile() document: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    function field(key: string, max: number) {
      const value = body?.[key];
      if (typeof value !== "string" || !value.trim() || value.trim().length > max) throw new BadRequestException("Enter a valid " + key + ".");
      return value.trim();
    }
    if (action === "assign") {
      const arrangement = field("arrangement", 10);
      if (arrangement !== "Supplier" && arrangement !== "Buyer") throw new BadRequestException("Choose Supplier or Buyer.");
      return this.finance.advanceShipment(id, { arrangement: null }, { arrangement, carrier: field("carrier", 160) });
    }
    if (action === "dispatch") {
      if (!document?.buffer.length) throw new BadRequestException("Attach a shipment document.");
      let mime: string;
      try { mime = identifyFile(document.originalname, document.buffer); }
      catch { throw new BadRequestException("Choose a PDF, JPG, PNG or WebP shipment document."); }
      if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) throw new BadRequestException("Unsupported shipment document.");
      return this.finance.advanceShipment(id, { arrangement: { not: null }, dispatchedAt: null }, {
        lr: field("lr", 100), vehicle: field("vehicle", 40), dispatchedAt: new Date(), mime, document: new Uint8Array(document.buffer),
      });
    }
    if (action === "transit") return this.finance.advanceShipment(id, { dispatchedAt: { not: null }, transitAt: null }, { transitAt: new Date() });
    if (action === "track") return this.finance.advanceShipment(id, { transitAt: { not: null } }, { tracking: field("tracking", 500) });
    throw new BadRequestException("Unknown shipment action.");
  }

  @Get("purchase-orders/:id/shipment/document")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async shipmentDocument(@Param("id") id: string) {
    const file = await this.finance.shipmentDocument(id);
    return new StreamableFile(file.document, { type: file.mime, disposition: "inline" });
  }

  @Get("purchase-orders/:id/goods-receipts")
  goodsReceipts(@Param("id") id: string) {
    return this.finance.goodsReceipts(id);
  }

  @Patch("purchase-orders/:id/goods-receipts/:receiptId")
  editGoodsReceipt(@Param("id") id: string, @Param("receiptId") receiptId: string,
    @Body() input: GoodsReceiptDetailsDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.editGoodsReceipt(id, receiptId, input);
  }

  @Delete("purchase-orders/:id/goods-receipts/:receiptId")
  deleteGoodsReceipt(@Param("id") id: string, @Param("receiptId") receiptId: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.removeGoodsReceipt(id, receiptId);
  }

  @Get("purchase-orders/:id/goods-receipts/:receiptId/photo")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async goodsReceiptPhoto(@Param("id") id: string, @Param("receiptId") receiptId: string) {
    const receipt = await this.finance.goodsReceiptPhoto(id, receiptId);
    return new StreamableFile(receipt.photo, { type: receipt.photoMime, disposition: "inline" });
  }

  @Post("purchase-orders/:id/goods-receipts")
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 16 * 1024 } }))
  async recordGoodsReceipt(
    @Param("id") id: string,
    @Body("payload") payload: string,
    @UploadedFile() photo: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: SessionUser,
  ) {
    requireAdmin(user);
    if (!photo?.buffer.length) throw new BadRequestException("Attach a photo of the receipt.");
    let mime: string;
    try { mime = identifyFile(photo.originalname, photo.buffer); }
    catch { throw new BadRequestException("Choose a JPG, PNG or WebP receipt photo."); }
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
      throw new BadRequestException("Choose a JPG, PNG or WebP receipt photo.");
    }
    let data: unknown;
    try { data = JSON.parse(payload); }
    catch { throw new BadRequestException("Enter valid receipt details."); }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new BadRequestException("Enter valid receipt details.");
    const input: GoodsReceiptDto = await new ValidationPipe({ transform: true, whitelist: true }).transform(data, {
      type: "body", metatype: GoodsReceiptDto,
    });
    return this.finance.receive(id, input, { input, actor: user, photo: photo.buffer, mime });
  }

  @Post("documents")
  create(@Body() input: CreateFinanceDraftDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.create(input, user);
  }

  @Patch("documents/:id")
  edit(@Param("id") id: string, @Body() input: FinanceDraftDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.edit(id, input, user);
  }

  @Post("documents/:id/finalize")
  finalize(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.finalize(id, user);
  }

  @Post("documents/:id/credit-notes")
  credit(@Param("id") id: string, @Body() input: RecordFinanceCreditDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.credit(id, input, user);
  }

  @Post("documents/:id/payments")
  record(@Param("id") id: string, @Body() input: RecordFinancePaymentDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.record(id, input, user);
  }
}
