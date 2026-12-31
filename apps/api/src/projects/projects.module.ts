import { hasAdminAccess } from "@herbal/types";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

const label = z.string().trim().min(1).max(200);
const groupSchema = z.object({
  name: label,
  company: z.string().trim().toLowerCase(),
  categories: z.array(label),
  contactIds: z.array(label),
});
const date = z.union([z.literal(""), z.iso.date()]);
const projectSchema = z.object({
  title: label,
  ownerId: label,
  groupId: label.nullable(),
  schedule: z.enum(["Flexible", "Fixed"]),
  strict: z.boolean(),
  start: date,
  end: date,
  description: z.string().max(30000),
  work: z
    .array(z.object({ kind: z.enum(["Task", "Phase", "Issue"]), name: label, done: z.boolean() }))
    .max(500),
  isPublic: z.boolean(),
  template: z.boolean(),
  archived: z.boolean(),
});
function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new BadRequestException(issue.path.join(".") + " " + issue.message);
  }
  return result.data;
}
@Controller("projects")
export class ProjectsController {
  constructor(private readonly db: PrismaService) {}
  private async contacts() {
    const rows = await this.db.customer.findMany({
      where: { status: { not: "archived" } },
      select: { id: true, name: true, company: true, type: true, email: true, phone: true, city: true },
      orderBy: { name: "asc" },
    });
    return rows.map((c) => ({
      ...c,
      company: c.company?.trim() || "",
      key: c.company?.trim().toLowerCase() || "",
    }));
  }
  @Get()
  async list(@CurrentUser() user: SessionUser) {
    const [projects, groups, contacts, owners] = await Promise.all([
      this.db.crmProject.findMany({
        where: hasAdminAccess(user.role) ? {} : { OR: [{ ownerId: user.id }, { isPublic: true }] },
        orderBy: { number: "desc" },
      }),
      this.db.projectGroup.findMany({ orderBy: { name: "asc" } }),
      this.contacts(),
      this.db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { projects, groups, contacts, owners };
  }
  @Post("groups")
  async group(@Body() body: unknown) {
    const data = parse(groupSchema, body);
    const company = (await this.contacts()).filter((c) => c.key === data.company);
    const members = company.filter((c) => !data.categories.length || data.categories.includes(c.type));
    if (
      !members.length ||
      data.categories.some((t) => !company.some((c) => c.type === t)) ||
      data.contactIds.some((id) => !members.some((c) => c.id === id))
    )
      throw new BadRequestException("Choose contacts from the selected company and categories.");
    try {
      return await this.db.projectGroup.create({ data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ConflictException("This company already has a group with that name.");
      throw e;
    }
  }
  @Post()
  create(@Body() body: unknown) {
    return this.save(body);
  }
  @Patch(":id")
  update(@Param("id") id: string, @Body() body: unknown) {
    return this.save(body, id);
  }
  private async save(body: unknown, id?: string) {
    const data = parse(projectSchema, body);
    if ((data.strict || data.schedule === "Fixed") && (!data.start || !data.end))
      throw new BadRequestException("Fixed and strict projects require both dates.");
    if (data.start && data.end && data.start > data.end)
      throw new BadRequestException("End date must be on or after start date.");
    if (!(await this.db.user.count({ where: { id: data.ownerId } })))
      throw new BadRequestException("Select an existing owner.");
    if (data.groupId && !(await this.db.projectGroup.count({ where: { id: data.groupId } })))
      throw new BadRequestException("Select an existing group.");
    if (!id) return this.db.crmProject.create({ data });
    if (!(await this.db.crmProject.count({ where: { id } })))
      throw new NotFoundException("Project not found.");
    return this.db.crmProject.update({ where: { id }, data });
  }
}
@Module({ controllers: [ProjectsController] })
export class ProjectsModule {}
