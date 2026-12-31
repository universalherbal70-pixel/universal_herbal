import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Res, StreamableFile, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { Prisma } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { Response } from "express";
import { productReturnCreditStatuses, productReturnStockStatuses, type ProductReturnKind, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { FILE_UPLOAD_LIMIT } from "../data-jobs/storage.util";
import { cleanDocumentName, identifyFile } from "../documents/document-files";
import { PrismaService } from "../prisma/prisma.service";
import { CreateProductReturnDto, ProductReturnStatusDto } from "./product-returns.dto";

const details = {
  lines: { orderBy: { position: "asc" } },
  attachments: { select: { id: true, name: true, mimeType: true, size: true } },
} satisfies Prisma.ProductReturnInclude;

type AttachmentUpload = { originalname: string; buffer: Buffer };

@Controller("inventory/returns")
export class ProductReturnsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.productReturn.findMany({
      include: details,
      orderBy: [{ returnedOn: "desc" }, { number: "desc" }],
    });
  }

  @Get("options")
  async options() {
    const [invoices, financeDocuments, vendors] = await Promise.all([
      this.prisma.invoice.findMany({ select: { id: true, number: true }, orderBy: { createdAt: "desc" } }),
      this.prisma.financeDocument.findMany({
        where: { status: "open" }, select: { id: true, number: true, party: true, kind: true }, orderBy: { createdAt: "desc" },
      }),
      this.prisma.vendor.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    ]);
    return {
      documents: [
        ...invoices.map((invoice) => ({ id: `invoice:${invoice.id}`, kind: "customer", label: invoice.number })),
        ...financeDocuments.map((doc) => ({
          id: `finance:${doc.id}`, kind: doc.kind === "invoice" ? "customer" : "supplier", label: `${doc.number} | ${doc.party}`,
        })),
      ],
      vendors: [...new Set(vendors.map((vendor) => vendor.name))],
    };
  }

  @Post()
  @UseInterceptors(FilesInterceptor("files", 5, { limits: { fileSize: FILE_UPLOAD_LIMIT, files: 5, fields: 1, fieldSize: 64 * 1024 } }))
  async create(@Body("data") encoded: unknown, @UploadedFiles() files: AttachmentUpload[] = [], @CurrentUser() user: SessionUser) {
    let input: unknown;
    try { input = typeof encoded === "string" ? JSON.parse(encoded) : null; }
    catch { throw new BadRequestException("Invalid return details."); }
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestException("Invalid return details.");

    const dto = plainToInstance(CreateProductReturnDto, input);
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    if (errors.length) throw new BadRequestException("Check the return details and enter a product, batch, and valid quantity on each line.");

    const previous = await this.prisma.productReturn.findUnique({ where: { requestId: dto.requestId }, include: details });
    if (previous) {
      if (previous.createdBy !== user.id) throw new ConflictException("This return request is already in use.");
      return previous;
    }
    if (files.reduce((size, file) => size + file.buffer.length, 0) > FILE_UPLOAD_LIMIT) {
      throw new BadRequestException("Attachments must total 10 MB or less.");
    }
    const attachments = files.map((file) => {
      const name = cleanDocumentName(file.originalname);
      return { name, mimeType: identifyFile(name, file.buffer), size: file.buffer.length, content: new Uint8Array(file.buffer) };
    });
    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.lines.map((line) => line.productId) } }, select: { id: true, name: true, sku: true },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));
    const lines = dto.lines.map((line, position) => {
      const product = productsById.get(line.productId);
      if (!product) throw new BadRequestException("Select an existing product for each return line.");
      return { ...line, batch: line.batch.trim(), position, productName: product.name, sku: product.sku };
    });
    const linkedDocumentLabel = await this.linkedDocumentLabel(dto.kind, dto.linkedDocumentId);

    try {
      return await this.prisma.productReturn.create({
        data: {
          requestId: dto.requestId, kind: dto.kind, returnedOn: dto.returnedOn, party: dto.party.trim(),
          warehouse: dto.warehouse.trim(), originalDocument: dto.originalDocument.trim(),
          linkedDocumentId: dto.linkedDocumentId || null, linkedDocumentLabel,
          reference: dto.reference?.trim() || null, notes: dto.notes?.trim() || null,
          stockStatus: productReturnStockStatuses[dto.kind][0], creditStatus: "Pending", createdBy: user.id,
          lines: { create: lines }, attachments: { create: attachments },
        },
        include: details,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const saved = await this.prisma.productReturn.findUnique({ where: { requestId: dto.requestId }, include: details });
        if (saved?.createdBy === user.id) return saved;
      }
      throw error;
    }
  }

  @Patch(":id/status")
  async updateStatus(@Param("id") id: string, @Body() dto: ProductReturnStatusDto, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator access is required.");
    const record = await this.prisma.productReturn.findUnique({ where: { id }, select: { kind: true } });
    if (!record) throw new NotFoundException("Return not found.");
    const kind = record.kind as ProductReturnKind;
    if (!productReturnStockStatuses[kind].some((status) => status === dto.stockStatus) ||
        !productReturnCreditStatuses[kind].some((status) => status === dto.creditStatus)) {
      throw new BadRequestException("Choose stock and credit statuses for this return type.");
    }
    return this.prisma.productReturn.update({ where: { id }, data: dto, include: details });
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator access is required.");
    const result = await this.prisma.productReturn.deleteMany({ where: { id, creditStatus: "Pending" } });
    if (!result.count) throw new ConflictException("Only returns with pending credit can be deleted.");
    return { id };
  }

  @Get(":id/attachments/:attachmentId")
  async download(@Param("id") id: string, @Param("attachmentId") attachmentId: string, @Res({ passthrough: true }) response: Response) {
    const file = await this.prisma.productReturnAttachment.findFirst({ where: { id: attachmentId, returnId: id } });
    if (!file) throw new NotFoundException("Attachment not found.");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const name = encodeURIComponent(file.name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
    return new StreamableFile(file.content, {
      type: file.mimeType, length: file.size, disposition: `attachment; filename*=UTF-8''${name}`,
    });
  }

  private async linkedDocumentLabel(kind: ProductReturnKind, key?: string) {
    if (!key) return null;
    const [source, id] = key.split(":");
    const item = source === "invoice" && kind === "customer"
      ? await this.prisma.invoice.findUnique({ where: { id: id ?? "" }, select: { number: true } })
      : source === "finance" ? await this.prisma.financeDocument.findFirst({
          where: { id: id ?? "", status: "open", kind: kind === "customer" ? "invoice" : "bill" }, select: { number: true },
        }) : null;
    if (!item) throw new BadRequestException("Choose an invoice or bill that matches this return type.");
    return item.number;
  }
}
