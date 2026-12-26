import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CrmTask, TaskPriority, TaskRecordKind, TaskStatus, TaskType } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import type { SaveTaskDto, TaskQuery } from "./tasks.dto";

const relations = {
  assignee: { select: { name: true } },
  lead: { select: { id: true, name: true } },
  deal: { select: { id: true, name: true, company: true, details: true } },
  contact: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
} satisfies Prisma.CrmTaskInclude;

const recordFields = { lead: "leadId", deal: "dealId", contact: "contactId", company: "companyId" } as const;
type TaskRow = Prisma.CrmTaskGetPayload<{ include: typeof relations }>;

function taskFromRow(row: TaskRow): CrmTask {
  const { deal } = row;
  const dealName = deal && ((deal.details as { deal?: unknown } | null)?.deal ? deal.name : deal.company?.trim() || deal.name);
  return {
    id: row.id,
    taskType: row.taskType as TaskType,
    title: row.title,
    description: row.description,
    assigneeId: row.assigneeId,
    assigneeName: row.assignee?.name ?? null,
    priority: row.priority as TaskPriority,
    status: row.status as TaskStatus,
    dueDate: row.dueDate,
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    link: deal && dealName ? { kind: "deal", id: deal.id, name: dealName }
      : row.lead ? { kind: "lead", ...row.lead }
      : row.contact ? { kind: "contact", ...row.contact }
      : row.company ? { kind: "company", ...row.company } : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService, private readonly users: UsersService) {}

  async list(query: TaskQuery, userId: string) {
    const admin = await this.users.isAdmin(userId);
    const rows = await this.prisma.crmTask.findMany({
      where: {
        ...(!admin ? { assigneeId: userId } : {}),
        ...(query.recordKind && query.recordId ? { [recordFields[query.recordKind]]: query.recordId } : {}),
      },
      include: relations,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(taskFromRow);
  }

  private async recordLink(kind?: TaskRecordKind | null, id?: string | null) {
    const empty = { leadId: null, dealId: null, contactId: null, companyId: null };
    if (!kind && !id) return empty;
    if (!kind || !id) throw new BadRequestException("Choose a record type and a record.");
    const where = { id };
    const select = { id: true };
    const record = await (kind === "company" ? this.prisma.businessAccount.findUnique({ where, select })
      : kind === "contact" ? this.prisma.customer.findUnique({ where, select })
        : kind === "deal" ? this.prisma.deal.findUnique({ where, select })
        : this.prisma.lead.findUnique({ where, select }));
    if (!record) throw new NotFoundException("Linked record not found.");
    return { ...empty, [recordFields[kind]]: id };
  }

  async save(dto: SaveTaskDto, userId: string, id?: string) {
    const admin = await this.users.isAdmin(userId);
    const where = admin ? {} : { assigneeId: userId };
    const existing = id ? await this.editableTask(id, where) : undefined;
    if (dto.assigneeId !== userId) {
      if (!admin) throw new ForbiddenException("Only administrators can assign tasks to other users.");
      if (existing?.assigneeId !== dto.assigneeId) await this.users.findOne(dto.assigneeId, true);
    }
    if (dto.dueDate && dto.dueAt) throw new BadRequestException("Choose a date only or a date and time.");
    const links = await this.recordLink(dto.recordKind, dto.recordId);
    const data = {
      ...links,
      taskType: dto.taskType,
      title: dto.title.trim(),
      description: dto.description.trim(),
      assigneeId: dto.assigneeId,
      priority: dto.priority,
      dueDate: dto.dueDate ?? null,
      dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      status: dto.status,
      completedAt: dto.status === "done" ? existing?.completedAt ?? new Date() : null,
    };
    if (!existing) return taskFromRow(await this.prisma.crmTask.create({ data, include: relations }));
    return this.update(existing, where, data);
  }

  async remove(id: string, userId: string) {
    const admin = await this.users.isAdmin(userId);
    return this.prisma.$transaction(async tx => {
      const result = await tx.crmTask.deleteMany({ where: { id, ...(!admin && { assigneeId: userId }) } });
      if (!result.count) throw new NotFoundException("Task not found.");
      // Migrated completed tasks can also have a matching timeline entry.
      await tx.activity.deleteMany({ where: { id, kind: "sales-activity:task" } });
      return { id };
    });
  }

  async changePriority(id: string, priority: TaskPriority, userId: string) {
    const where = await this.users.isAdmin(userId) ? {} : { assigneeId: userId };
    const existing = await this.editableTask(id, where);
    if (existing.priority === priority) return taskFromRow(existing);
    return this.update(existing, where, { priority });
  }

  async changeType(id: string, taskType: TaskType, userId: string) {
    const where = await this.users.isAdmin(userId) ? {} : { assigneeId: userId };
    const existing = await this.editableTask(id, where);
    if (existing.taskType === taskType) return taskFromRow(existing);
    return this.update(existing, where, { taskType });
  }

  async changeStatus(id: string, status: TaskStatus, userId: string) {
    const where = await this.users.isAdmin(userId) ? {} : { assigneeId: userId };
    const existing = await this.editableTask(id, where);
    if (existing.status === status) return taskFromRow(existing);
    return this.update(existing, where, { status, completedAt: status === "done" ? new Date() : null });
  }

  private async editableTask(id: string, where: Prisma.CrmTaskWhereInput) {
    const row = await this.prisma.crmTask.findFirst({ where: { id, ...where }, include: relations });
    if (!row) throw new NotFoundException("Task not found.");
    return row;
  }

  private async update(existing: TaskRow, where: Prisma.CrmTaskWhereInput, data: Prisma.CrmTaskUncheckedUpdateInput) {
    try {
      return taskFromRow(await this.prisma.crmTask.update({
        where: { ...where, id: existing.id, updatedAt: existing.updatedAt },
        data,
        include: relations,
      }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new ConflictException("This task changed. Reload it and try again.");
      }
      throw error;
    }
  }
}
