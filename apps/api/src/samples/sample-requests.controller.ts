import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma, type SampleRequest } from "@prisma/client";
import { sampleProgressStatus, sampleTrialStatuses, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSampleGroupDto, EditSampleDescriptionDto, CreateSampleRequestDto, SampleProgressDto, SampleRequestDto } from "./sample-requests.dto";

const sampleRoles = ["admin", "sales"];

@Controller("samples")
export class SampleRequestsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.sampleRequest.findMany({ orderBy: [{ requestedOn: "desc" }, { number: "desc" }] });
  }

  @Get("assignees")
  async assignees() {
    const [people, excluded] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: { in: sampleRoles } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.workspaceOption.findMany({
        where: { group: "sampleAssigneeExclusions" }, select: { value: true },
      }),
    ]);
    // Keep historical assignees available in reports and existing requests.
    const hidden = new Set(excluded.map(row => row.value));
    return people.map(person => ({ ...person, availableForNew: !hidden.has(person.id) }));
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const request = await this.prisma.sampleRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Sample request not found.");
    return request;
  }

  @Get(":id/products")
  async products(@Param("id") id: string) {
    const sample = await this.findOne(id);
    if (!sample.groupId) return [sample];
    return this.prisma.sampleRequest.findMany({
      where: { groupId: sample.groupId, customerId: sample.customerId, companyId: sample.companyId },
      orderBy: { number: "asc" },
    });
  }

  @Post(":id/products")
  async addProducts(@Param("id") id: string, @Body() { items }: CreateSampleGroupDto, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Only admins can add sample products.");
    const sample = await this.findOne(id);
    if (new Set(items.map(item => item.productId)).size !== items.length ||
        new Set(items.map(item => item.requestId)).size !== items.length) {
      throw new BadRequestException("Choose different products for each line.");
    }
    const groupId = sample.groupId ?? sample.requestId;
    const data = await Promise.all(items.map(async ({ requestId, ...input }) => {
      if (input.customerId !== sample.customerId || input.trialStatus !== "Requested" ||
          input.conversionStatus !== "Pending" || input.dispatchedOn) {
        throw new BadRequestException("Add new products for the original sample contact.");
      }
      const row = await this.prepare({ ...input, contactPerson: sample.contactPerson,
        requestedOn: sample.requestedOn, assigneeId: sample.assigneeId });
      return { ...row, customerName: sample.customerName, companyId: sample.companyId,
        groupId, requestId, createdBy: user.id };
    }));
    return this.prisma.$transaction(async tx => {
      if (!sample.groupId) {
        const linked = await tx.sampleRequest.updateMany({
          where: { id, groupId: null, customerId: sample.customerId }, data: { groupId },
        });
        if (!linked.count) throw new ConflictException("Sample changed. Refresh and try again.");
      }
      const where = { groupId, customerId: sample.customerId, companyId: sample.companyId };
      const existing = await tx.sampleRequest.findMany({ where });
      if (!existing.some(row => row.id === id)) throw new ConflictException("Sample changed. Refresh and try again.");
      const pending = data.filter(item => !existing.some(row => row.requestId === item.requestId &&
        row.productId === item.productId && row.createdBy === user.id));
      if (pending.some(item => existing.some(row => row.productId === item.productId))) {
        throw new ConflictException("This product is already on the request.");
      }
      if (pending.length) await tx.sampleRequest.createMany({ data: pending });
      return tx.sampleRequest.findMany({ where, orderBy: { number: "asc" } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post("group")
  async createGroup(@Body() { companyId, items }: CreateSampleGroupDto, @CurrentUser() user: SessionUser) {
    const first = items[0];
    if (items.some(row => row.customerId !== first.customerId || row.requestedOn !== first.requestedOn ||
      row.assigneeId !== first.assigneeId || row.contactPerson !== first.contactPerson ||
      row.trialStatus !== "Requested" || row.conversionStatus !== "Pending" || row.dispatchedOn)) {
      throw new BadRequestException("Use the same contact, request date and employee for all new products.");
    }
    if (new Set(items.map(row => row.productId)).size !== items.length ||
        new Set(items.map(row => row.requestId)).size !== items.length) {
      throw new BadRequestException("Choose a different product on each line.");
    }
    const groupId = first.requestId;
    const previous = await this.prisma.sampleRequest.findMany({ where: { groupId } });
    if (previous.length) {
      if (previous.length === items.length && previous.every(row => row.createdBy === user.id &&
        row.companyId === (companyId ?? null) && row.customerId === first.customerId &&
        items.some(item => item.requestId === row.requestId && item.productId === row.productId))) return previous;
      throw new ConflictException("This sample request already exists. Refresh the record.");
    }
    let companyName: string | undefined;
    if (companyId) {
      const company = await this.prisma.businessAccount.findUnique({ where: { id: companyId }, select: { name: true } });
      const contact = await this.prisma.customer.findUnique({ where: { id: first.customerId }, select: { company: true, contactDetails: true } });
      const ids = (contact?.contactDetails as { linkedCompanyIds?: string[] } | null)?.linkedCompanyIds;
      const linked = company && (ids?.length ? ids.includes(companyId) :
        contact?.company?.trim().toLowerCase() === company.name.trim().toLowerCase() &&
        await this.prisma.businessAccount.count({ where: { name: { equals: company.name, mode: "insensitive" } } }) === 1);
      if (!company || !linked) throw new BadRequestException("Choose a contact linked to this company.");
      companyName = company.name;
    }
    const data = await Promise.all(items.map(async ({ requestId, ...input }) => {
      const row = await this.prepare(input);
      return { ...row, customerName: companyName ?? row.customerName, requestId, groupId, companyId, createdBy: user.id };
    }));
    return this.prisma.sampleRequest.createManyAndReturn({ data });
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
    if (existing.groupId && input.customerId !== existing.customerId) {
      throw new BadRequestException("A grouped sample must stay with its original contact.");
    }
    if ((input.trialStatus && input.trialStatus !== existing.trialStatus) ||
        (input.conversionStatus && input.conversionStatus !== existing.conversionStatus)) {
      throw new BadRequestException("Use the progress actions to change the sample status.");
    }
    if (input.dispatchedOn && !existing.dispatchedOn) {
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

  @Patch(":id/description")
  async description(@Param("id") id: string, @Body() input: EditSampleDescriptionDto, @CurrentUser() user: SessionUser) {
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Only admins can edit sample descriptions.");
    const note = (value?: string | null) => value === undefined ? undefined : value?.trim() || null;
    const [updated] = await this.prisma.sampleRequest.updateManyAndReturn({
      where: { id },
      data: {
        discussion: note(input.discussion), samplingNotes: note(input.samplingNotes),
        feedback: note(input.feedback), followUpOn: input.followUpOn, followUpNotes: note(input.followUpNotes),
      },
    });
    if (!updated) throw new NotFoundException("Sample request not found.");
    return updated;
  }

  @Patch(":id/approve")
  async approve(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    if (!sampleRoles.includes(user.role)) throw new ForbiddenException("Only sales staff and admins can approve sample requests.");
    const [updated] = await this.prisma.sampleRequest.updateManyAndReturn({
      where: { id, trialStatus: { in: ["Requested", "Awaiting approval"] }, dispatchedOn: null },
      data: { trialStatus: "Awaiting dispatch" },
    });
    if (updated) return updated;
    const existing = await this.prisma.sampleRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Sample request not found.");
    if (existing.trialStatus === "Awaiting dispatch" && !existing.dispatchedOn) return existing;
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
      const step = sampleTrialStatuses.findIndex((status) => status === sampleProgressStatus(current.trialStatus));
      if (step < 0 || input.trialStatus === "Awaiting dispatch" || sampleTrialStatuses[step + 1] !== input.trialStatus ||
          (input.trialStatus === "Awaiting approval" && Boolean(current.dispatchedOn))) {
        throw new ConflictException("This request has moved. Refresh to see its next action.");
      }
      data.trialStatus = input.trialStatus;
      if (input.trialStatus === "Dispatched") {
        const courier = input.courierPartner?.trim();
        if (!courier) throw new BadRequestException("Assign a courier before dispatching the sample.");
        data.courierPartner = courier;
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
    if (!hasAdminAccess(user.role)) throw new ForbiddenException("Only admins can delete sample requests.");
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
      ...input, customerName: existing?.companyId ? existing.customerName : customerName, productName, productSku, assigneeName, batchNumber,
      trialStatus: input.dispatchedOn && input.trialStatus === "Awaiting dispatch" ? "Dispatched" : input.trialStatus,
      contactPerson: input.contactPerson.trim(), quantity: input.quantity.trim(), application: input.application.trim(),
      discussion: input.discussion === undefined ? undefined : input.discussion?.trim() || null,
      samplingNotes: input.samplingNotes === undefined ? undefined : input.samplingNotes?.trim() || null,
      followUpNotes: input.followUpNotes === undefined ? undefined : input.followUpNotes?.trim() || null,
      trackingNumber: input.trackingNumber?.trim() || null, feedback: input.feedback?.trim() || null,
      dispatchedOn: input.dispatchedOn ?? null, followUpOn: input.followUpOn ?? null,
    };
  }
}

@Module({ controllers: [SampleRequestsController] })
export class SampleRequestsModule {}
