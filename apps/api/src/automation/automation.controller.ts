import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IsBoolean, IsIn, Matches, MaxLength } from "class-validator";
import { automationLeadSources, type AutomationWorkflowInput, type SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { UsersModule } from "../users/users.module";
import { UsersService } from "../users/users.service";

class AutomationWorkflowDto implements AutomationWorkflowInput {
  @Matches(/\S/)
  @MaxLength(160)
  name!: string;

  @IsIn(automationLeadSources)
  source!: AutomationWorkflowInput["source"];

  @Matches(/\S/)
  @MaxLength(100)
  assigneeId!: string;

  @IsBoolean()
  enabled!: boolean;
}

@Controller("automation")
export class AutomationController {
  constructor(private readonly prisma: PrismaService, private readonly users: UsersService) {}

  @Get("workflows")
  workflows() {
    return this.prisma.automationWorkflow.findMany({ orderBy: { updatedAt: "desc" } });
  }

  @Get("runs")
  runs(@CurrentUser() user: SessionUser) {
    return this.prisma.automationRun.findMany({
      where: hasAdminAccess(user.role) ? {} : { actorId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, workflowName: true, leadId: true, status: true, detail: true, createdAt: true },
      take: 100,
    });
  }

  @Post("workflows")
  async create(@Body() dto: AutomationWorkflowDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.save(dto);
  }

  @Patch("workflows/:id")
  async update(@Param("id") id: string, @Body() dto: AutomationWorkflowDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.save(dto, id);
  }

  private async save(dto: AutomationWorkflowDto, id?: string) {
    const assignee = await this.prisma.user.findFirst({
      where: { id: dto.assigneeId, role: "sales" }, select: { name: true },
    });
    if (!assignee) throw new BadRequestException("Choose a Sales assignee.");
    const data = { ...dto, name: dto.name.trim(), assigneeName: assignee.name };
    try {
      return id ? await this.prisma.automationWorkflow.update({ where: { id }, data })
        : await this.prisma.automationWorkflow.create({ data });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("A workflow already exists for this lead source.");
        if (error.code === "P2025") throw new NotFoundException("Workflow not found.");
      }
      throw error;
    }
  }
}

@Module({ imports: [UsersModule], controllers: [AutomationController] })
export class AutomationModule {}
