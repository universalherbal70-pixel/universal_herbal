import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma, type SampleRequest } from "@prisma/client";
import { sampleTrialStatuses, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSampleRequestDto, SampleProgressDto, SampleRequestDto } from "./sample-requests.dto";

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

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const request = await this.prisma.sampleRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Sample request not found.");
    return request;
  }

  @Post()
  async create(@Body() { requestId, ...input }: CreateSampleRequestDto, @CurrentUser() user: SessionUser) {
    const existing = await this.prisma.sampleRequest.findUnique({ where: { requestId } });
    if (existing) {
      if (existing.createdBy !== user.id) throw new ConflictException("This request identifier is already in use.");
      return existing;
    }
    if (input.trialStatus !== "Requested" || input.conversionStatus !== "Pending" || input.dispatchedOn) {
      throw new BadRequestException("New samples must start as a request.");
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
    const existing = await this.findOne(id);
    if ((input.trialStatus && input.trialStatus !== existing.trialStatus) ||
        (input.conversionStatus && input.conversionStatus !== existing.conversionStatus)) {
      throw new BadRequestException("Use the progress actions to change the sample status.");
    }
    if (input.dispatchedOn && !existing.dispatchedOn &&
        ["Requested", "Awaiting approval", "Awaiting dispatch"].includes(existing.trialStatus)) {
      throw new BadRequestException("Mark the sample dispatched before editing the dispatch date.");
    }
    const [updated] = await this.prisma.sampleRequest.updateManyAndReturn({
      where: { id, trialStatus: existing.trialStatus, conversionStatus: existing.conversionStatus, dispatchedOn: existing.dispatchedOn },
      data: await this.prepare({
        ...input,
        trialStatus: input.trialStatus ?? existing.trialStatus,
        conversionStatus: input.conversionStatus ?? existing.conversionStatus,
        dispatchedOn: input.dispatchedOn === undefined ? existing.dispatchedOn : input.dispatchedOn,
      }, existing),
    });
    if (!updated) throw new ConflictException("This request changed. Refresh and try again.");
    return updated;
  }

  @Patch(":id/approve")
  async approve(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (!sampleRoles.includes(user.role)) throw new ForbiddenException("Only sales staff and admins can approve sample requests.");
    const [updated] = await this.prisma.sampleRequest.updateManyAndReturn({
      where: { id, trialStatus: "Awaiting approval", dispatchedOn: null },
      data: { trialStatus: "Awaiting dispatch" },
    });
    if (updated) return updated;
    const existing = await this.prisma.sampleRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Sample request not found.");
    if (existing.trialStatus === "Awaiting dispatch" && !existing.dispatchedOn) return existing;
    if (existing.trialStatus === "Requested") throw new ConflictException("Send the request for approval first.");
    throw new ConflictException("This sample request has already moved past approval.");
  }

  @Patch(":id/progress")
  async updateProgress(@Param("id") id: string, @Body() input: SampleProgressDto, @CurrentUser() user: SessionUser) {
    if (!sampleRoles.includes(user.role)) throw new ForbiddenException("Only sales staff and admins can update sample progress.");
    if (Boolean(input.trialStatus) === Boolean(input.conversionStatus)) {
      throw new BadRequestException("Choose one status to update.");
    }
    const current = await this.findOne(id);
    const data: Prisma.SampleRequestUpdateManyMutationInput = {};
    if (input.trialStatus) {
      if (input.trialStatus === current.trialStatus) return current;
      const step = sampleTrialStatuses.findIndex((status) => status === current.trialStatus);
      if (step < 0 || input.trialStatus === "Awaiting dispatch" || sampleTrialStatuses[step + 1] !== input.trialStatus ||
          (input.trialStatus === "Awaiting approval" && Boolean(current.dispatchedOn))) {
        throw new ConflictException("This request has moved. Refresh to see its next action.");
      }
      data.trialStatus = input.trialStatus;
      if (input.trialStatus === "Dispatched" && !current.dispatchedOn) {
        const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
        if (today < current.requestedOn) throw new BadRequestException("Dispatch date must be on or after the request date.");
        data.dispatchedOn = today;
      }
    } else if (input.conversionStatus) {
      if (input.conversionStatus === current.conversionStatus) return current;
      if (current.trialStatus !== "Trial complete") throw new ConflictException("Complete the trial before updating conversion.");
      data.conversionStatus = input.conversionStatus;
    }
    const [updated] = await this.prisma.sampleRequest.updateManyAndReturn({
      where: {
        id, trialStatus: current.trialStatus, conversionStatus: current.conversionStatus,
        requestedOn: current.requestedOn, dispatchedOn: current.dispatchedOn,
      },
      data,
    });
    if (!updated) throw new ConflictException("This request changed. Refresh and try again.");
    return updated;
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (user.role !== "admin") throw new ForbiddenException("Only admins can delete sample requests.");
    const { count } = await this.prisma.sampleRequest.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException("Sample request not found.");
    return { id };
  }

  private async prepare(input: Omit<CreateSampleRequestDto, "requestId" | "trialStatus" | "conversionStatus"> & {
    trialStatus: string; conversionStatus: string;
  }, existing?: SampleRequest) {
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
      trialStatus: input.dispatchedOn && input.trialStatus === "Awaiting dispatch" ? "Dispatched" : input.trialStatus,
      contactPerson: input.contactPerson.trim(), quantity: input.quantity.trim(), application: input.application.trim(),
      trackingNumber: input.trackingNumber?.trim() || null, feedback: input.feedback?.trim() || null,
      dispatchedOn: input.dispatchedOn ?? null, followUpOn: input.followUpOn ?? null,
    };
  }
}

@Module({ controllers: [SampleRequestsController] })
export class SampleRequestsModule {}
