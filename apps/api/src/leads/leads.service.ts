import { Injectable, NotFoundException } from "@nestjs/common";
import type { Lead } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import { mapLead } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateLeadDto, UpdateLeadDto } from "./dto/lead.dto";

export interface LeadQuery extends PageQuery {
  stage?: string;
  source?: string;
  ownerId?: string;
}

const ACCENTS = ["#3F7D5B", "#C58A2C", "#A06B9A", "#3E7CB1", "#B06A6A", "#7A8F3C"];
const SORTS = new Set(["name", "value", "probability", "expectedCloseAt", "createdAt"]);

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: LeadQuery): Prisma.LeadWhereInput {
    return {
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { company: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
              { city: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
  }

  async findAll(query: LeadQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "createdAt";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where = this.where(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        orderBy: [{ [sort]: direction }, { id: "asc" }],
        skip,
        take,
      }),
      this.prisma.lead.count({ where }),
    ]);

    return paginate(rows.map(mapLead), total, page, pageSize);
  }

  async pipeline() {
    const groups = await this.prisma.lead.groupBy({
      by: ["stage"],
      _count: { _all: true },
      _sum: { value: true },
    });
    const stages = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];
    const data = stages.map((stage) => {
      const group = groups.find((item) => item.stage === stage);
      return {
        stage,
        count: group?._count._all ?? 0,
        value: group?._sum.value ?? 0,
      };
    });
    return {
      stages: data,
      open: data
        .filter((item) => !["won", "lost"].includes(item.stage))
        .reduce((sum, item) => sum + item.value, 0),
      won: data.find((item) => item.stage === "won")?.value ?? 0,
    };
  }

  async findOne(id: string): Promise<Lead> {
    const row = await this.prisma.lead.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Lead not found");
    return mapLead(row);
  }

  async create(dto: CreateLeadDto, userId: string, ownerId = userId): Promise<Lead> {
    const count = await this.prisma.lead.count();
    const expected = dto.expectedCloseAt
      ? new Date(dto.expectedCloseAt)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const row = await this.prisma.lead.create({
      data: {
        name: dto.name,
        company: dto.company,
        email: dto.email?.trim().toLowerCase() ?? "",
        phone: dto.phone ?? "",
        details: dto.details ? { ...dto.details, address: dto.details.address ? { ...dto.details.address } : undefined } : undefined,
        stage: dto.stage ?? "new",
        source: dto.source,
        value: dto.value,
        probability: dto.probability ?? 20,
        city: dto.city ?? "",
        expectedCloseAt: expected,
        tags: dto.tags ?? [],
        notes: dto.notes,
        ownerId,
        accent: ACCENTS[count % ACCENTS.length],
        initials: initialsOf(dto.name),
      },
    });

    await this.prisma.activity.create({
      data: {
        kind: "lead",
        title: "New lead captured",
        detail: [row.name, row.city, dto.source === "unknown" ? "" : dto.source].filter(Boolean).join(" · "),
        actor: "API",
        actorId: userId,
        href: `/leads/${row.id}`,
      },
    });

    return mapLead(row);
  }

  async update(id: string, dto: UpdateLeadDto): Promise<Lead> {
    await this.findOne(id);
    const row = await this.prisma.lead.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.ownerId === "" ? { ownerId: null } : {}),
        ...(dto.email ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.expectedCloseAt ? { expectedCloseAt: new Date(dto.expectedCloseAt) } : {}),
        ...(dto.name ? { initials: initialsOf(dto.name) } : {}),
      },
    });
    return mapLead(row);
  }

  async remove(id: string) {
    const result = await this.prisma.lead.deleteMany({ where: { id } });
    if (!result.count) throw new NotFoundException("Lead not found");
    return { id, deleted: true };
  }
}
