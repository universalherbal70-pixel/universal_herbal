import { Body, Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSupportCaseDto, SupportMessageDto, SupportSolutionDto, UpdateSupportCaseDto } from "./support.dto";

const responseHours = { high: 4, medium: 24, low: 48 };
const conversation = { messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } satisfies Prisma.SupportCaseInclude;

@Controller("support")
export class SupportController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("cases")
  list() {
    return this.prisma.supportCase.findMany({ orderBy: { createdAt: "desc" } });
  }

  @Get("assignees")
  assignees() {
    return this.prisma.user.findMany({
      where: { role: { in: ["admin", "sales"] } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  @Post("cases")
  create(@Body() { body, ...input }: CreateSupportCaseDto) {
    return this.prisma.supportCase.create({
      data: {
        ...input,
        subject: input.subject.trim(), customer: input.customer.trim(),
        contact: input.contact.trim(), category: input.category.trim(),
        responseDueAt: new Date(Date.now() + responseHours[input.priority] * 3600000),
        messages: { create: { author: input.contact.trim(), body: body.trim(), customer: true } },
      },
      include: conversation,
    });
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
