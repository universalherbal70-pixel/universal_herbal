import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSupportCaseDto, SupportMessageDto, SupportSolutionDto, UpdateSupportCaseDto } from "./support.dto";

const responseHours = { high: 4, medium: 24, low: 48 };
const eligibleOrder = { status: "delivered", paymentStatus: "paid", payment: { is: { status: "paid" } } } satisfies Prisma.OrderWhereInput;
const ticketOrder = { order: { select: { number: true } } };
const conversation = { ...ticketOrder, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } satisfies Prisma.SupportCaseInclude;

@Controller("support")
export class SupportController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("cases")
  list() {
    return this.prisma.supportCase.findMany({ include: ticketOrder, orderBy: { createdAt: "desc" } });
  }

  @Get("assignees")
  assignees() {
    return this.prisma.user.findMany({
      where: { role: { in: ["admin", "sales"] } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  @Get("eligible-orders")
  eligibleOrders() {
    return this.prisma.order.findMany({
      where: eligibleOrder,
      select: { id: true, number: true, customer: { select: { company: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  @Post("cases")
  create(@Body() { body, orderId, subject, channel, category, priority, status, assigneeId }: CreateSupportCaseDto) {
    if (!orderId) throw new BadRequestException("Select a paid and delivered sales order.");
    return this.prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({
        where: { id: orderId, ...eligibleOrder },
        select: { customer: { select: { name: true, company: true } } },
      });
      if (!order) throw new BadRequestException("Tickets require a paid and delivered sales order.");
      const assignee = assigneeId ? await tx.user.findFirst({
        where: { id: assigneeId, role: { in: ["admin", "sales"] } }, select: { id: true, name: true },
      }) : null;
      if (assigneeId && !assignee) throw new NotFoundException("Assignee not found.");
      const contact = order.customer.name;
      return tx.supportCase.create({
        data: {
          orderId, subject: subject.trim(), customer: order.customer.company?.trim() || contact,
          contact, channel, category: category.trim(), priority, status: status ?? "open",
          assigneeId: assignee?.id, assigneeName: assignee?.name,
          responseDueAt: new Date(Date.now() + responseHours[priority] * 3600000),
          messages: { create: { author: contact, body: body.trim(), customer: true } },
        },
        include: conversation,
      });
    }, { isolationLevel: "Serializable" });
  }

  @Get("cases/:id")
  async detail(@Param("id") id: string) {
    const record = await this.prisma.supportCase.findUnique({ where: { id }, include: conversation });
    if (!record) throw new NotFoundException("Case not found.");
    return record;
  }

  @Patch("cases/:id")
  async update(@Param("id") id: string, @Body() input: UpdateSupportCaseDto) {
    const { assigneeId, status, satisfaction } = input;
    const assignee = assigneeId ? await this.prisma.user.findFirst({
      where: { id: assigneeId, role: { in: ["admin", "sales"] } }, select: { name: true },
    }) : null;
    if (assigneeId && !assignee) throw new NotFoundException("Assignee not found.");
    const changed = await this.prisma.supportCase.updateMany({
      where: { id },
      data: {
        status: status ?? undefined,
        satisfaction,
        ...(assigneeId !== undefined && { assigneeId, assigneeName: assignee?.name ?? null }),
      },
    });
    if (!changed.count) throw new NotFoundException("Case not found.");
    return this.detail(id);
  }

  @Post("cases/:id/replies")
  async reply(@Param("id") id: string, @Body() dto: SupportMessageDto, @CurrentUser() user: SessionUser) {
    await this.prisma.$transaction(async (tx) => {
      const supportCase = await tx.supportCase.findUnique({ where: { id }, select: { id: true } });
      if (!supportCase) throw new NotFoundException("Case not found.");
      await tx.supportCase.updateMany({ where: { id, firstResponseAt: null }, data: { firstResponseAt: new Date() } });
      await tx.supportMessage.create({ data: { caseId: id, body: dto.body.trim(), author: user.name } });
    });
    return this.detail(id);
  }

  @Get("solutions")
  solutions() {
    return this.prisma.supportSolution.findMany({ orderBy: { updatedAt: "desc" } });
  }

  @Post("solutions")
  createSolution(@Body() input: SupportSolutionDto) {
    return this.prisma.supportSolution.create({
      data: { title: input.title.trim(), category: input.category.trim(), body: input.body.trim() },
    });
  }

  @Patch("solutions/:id")
  async editSolution(@Param("id") id: string, @Body() input: SupportSolutionDto) {
    try {
      return await this.prisma.supportSolution.update({
        where: { id },
        data: { title: input.title.trim(), category: input.category.trim(), body: input.body.trim() },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new NotFoundException("Solution not found.");
      }
      throw error;
    }
  }
}

@Module({ controllers: [SupportController] })
export class SupportModule {}
