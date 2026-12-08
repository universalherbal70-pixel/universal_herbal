import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma, type SampleRequest } from "@prisma/client";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSampleRequestDto, SampleRequestDto } from "./sample-requests.dto";

const sampleRoles = ["admin", "sales"];

@Controller("samples")
export class SampleRequestsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.sampleRequest.findMany({ orderBy: [{ requestedOn: "desc" }, { number: "desc" }] });
  }

  @Get("assignees")
  assignees() {
    return this.prisma.user.findMany({
      where: { role: { in: sampleRoles } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  @Post()
  async create(@Body() { requestId, ...input }: CreateSampleRequestDto, @CurrentUser() user: SessionUser) {
    const existing = await this.prisma.sampleRequest.findUnique({ where: { requestId } });
    if (existing) {
      if (existing.createdBy !== user.id) throw new ConflictException("This request identifier is already in use.");
      return existing;
    }

    const data = await this.prepare(input);
    try {
      return await this.prisma.sampleRequest.create({ data: { ...data, requestId, createdBy: user.id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const saved = await this.prisma.sampleRequest.findUnique({ where: { requestId } });
        if (saved?.createdBy === user.id) return saved;
      }
      throw error;
    }
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() input: SampleRequestDto) {
    const existing = await this.prisma.sampleRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Sample request not found.");
    return this.prisma.sampleRequest.update({ where: { id }, data: await this.prepare(input, existing) });
  }

  private async prepare(input: SampleRequestDto, existing?: SampleRequest) {
    if (input.dispatchedOn && input.dispatchedOn < input.requestedOn) {
      throw new BadRequestException("Dispatch date must be on or after the request date.");
    }
    if (input.followUpOn && input.followUpOn < input.requestedOn) {
      throw new BadRequestException("Follow-up date must be on or after the request date.");
    }

    const [customer, product, assignee] = await Promise.all([
      this.prisma.customer.findUnique({ where: { id: input.customerId }, select: { name: true, company: true } }),
      this.prisma.product.findUnique({ where: { id: input.productId }, select: { name: true, sku: true, lotNumber: true, status: true } }),
      this.prisma.user.findFirst({ where: { id: input.assigneeId, role: { in: sampleRoles } }, select: { name: true } }),
    ]);
    const previousProduct = existing?.productId === input.productId;
    const customerName = customer ? customer.company || customer.name : existing?.customerId === input.customerId ? existing.customerName : null;
    const productName = product && (product.status !== "archived" || previousProduct) ? product.name : previousProduct ? existing.productName : null;
    const productSku = product?.sku ?? (previousProduct ? existing.productSku : null);
    const assigneeName = assignee?.name ?? (existing?.assigneeId === input.assigneeId ? existing.assigneeName : null);
    if (!customerName || !productName || !productSku || !assigneeName) {
      throw new BadRequestException("Choose a customer, catalogue product, and assigned employee.");
    }

    const batchNumber = input.batchNumber?.trim() || null;
    if (batchNumber && batchNumber !== product?.lotNumber && !(previousProduct && batchNumber === existing.batchNumber)) {
      throw new BadRequestException("Choose an available batch for the selected product.");
    }

    return {
      ...input, customerName, productName, productSku, assigneeName, batchNumber,
      contactPerson: input.contactPerson.trim(), quantity: input.quantity.trim(), application: input.application.trim(),
      trackingNumber: input.trackingNumber?.trim() || null, feedback: input.feedback?.trim() || null,
      dispatchedOn: input.dispatchedOn ?? null, followUpOn: input.followUpOn ?? null,
    };
  }
}

@Module({ controllers: [SampleRequestsController] })
export class SampleRequestsModule {}
