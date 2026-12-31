import { convertLead } from "./convert-lead";
import type { ConvertLeadDto } from "./dto/convert-lead.dto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Lead, LeadDetails, LeadStockStatus } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import { mapLead } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { stockHealth } from "../common/stock-health";
import { PrismaService } from "../prisma/prisma.service";
import type { ForecastTargetQueryDto, SaveForecastTargetDto } from "./dto/forecast-target.dto";
import { CreateLeadDto, UpdateLeadDto } from "./dto/lead.dto";

export interface LeadQuery extends PageQuery {
  stage?: string;
  source?: string;
  ownerId?: string;
}

const ACCENTS = ["#3F7D5B", "#C58A2C", "#A06B9A", "#3E7CB1", "#B06A6A", "#7A8F3C"];
const SORTS = new Set(["name", "value", "probability", "expectedCloseAt", "createdAt"]);
export const dealStageIds = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];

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

  async inventoryStatus(id: string): Promise<LeadStockStatus | null> {
    const lead = await this.findOne(id);
    return this.resolveRequestedStock(this.prisma, lead.details);
  }

  private async resolveRequestedStock(db: Prisma.TransactionClient, details?: LeadDetails): Promise<LeadStockStatus | null> {
    const item = details?.requestedItem?.trim();
    if (!item) return null;
    const quantity = details?.requestedQuantity;
    const exact = { equals: item, mode: "insensitive" as const };
    const matches = await db.product.findMany({
      where: {
        status: { not: "archived" },
        ...(details?.requestedProductId ? { id: details.requestedProductId } : {
          OR: [{ sku: exact }, { name: exact }, { chemicalName: exact }, { casNumber: exact }],
        }),
      },
      select: { name: true, sku: true, stock: true, reorderLevel: true, warehouse: true },
      take: 2,
    });
    if (matches.length !== 1) return { match: matches.length === 0 ? "unmatched" : "ambiguous", item, quantity };
    const product = matches[0];
    const health = stockHealth(product.stock, product.reorderLevel);
    const shortfall = Math.max(0, (quantity ?? 0) - product.stock);
    return {
      match: "matched", item: product.name, quantity, sku: product.sku, warehouse: product.warehouse,
      onHand: product.stock, reorderLevel: product.reorderLevel, health, shortfall,
      needsRestock: health !== "healthy" || shortfall > 0,
    };
  }

  private async notifyInventory(tx: Prisma.TransactionClient, lead: { id: string; name: string }, details?: LeadDetails) {
    const stock = await this.resolveRequestedStock(tx, details);
    if (!stock) return;
    const recipients = await tx.user.findMany({
      where: { role: { in: ["admin", "sales"] }, notificationPreferences: { none: { inApp: false } } },
      select: { id: true },
    });
    if (!recipients.length) return;
    const quantity = stock.quantity === undefined ? "" : ` × ${stock.quantity}`;
    const stockLabels = { healthy: "Healthy stock", low: "Low stock", critical: "Critical stock", out: "Out of stock" };
    const description = stock.match === "matched"
      ? `${stockLabels[stock.health]}. ${stock.onHand} on hand at ${stock.warehouse}.${stock.needsRestock ? " Needs restock." : ""}`
      : stock.match === "ambiguous" ? "Multiple inventory matches. Confirm the SKU." : "No matching item in Inventory.";
    await tx.notification.createMany({
      data: recipients.map(({ id }) => ({
        userId: id,
        type: "lead-stock-request",
        title: stock.match === "matched" && stock.needsRestock ? "Lead request needs restock" : "New lead stock request",
        body: `${lead.name} requested ${stock.item}${quantity}. ${description}`,
        href: "/inventory#lead-stock-requests",
        data: { leadId: lead.id, ...(stock.match === "matched" ? { sku: stock.sku } : {}) },
      })),
    });
  }

  private where(query: LeadQuery) {
    return {
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" as const } },
              { company: { contains: query.search, mode: "insensitive" as const } },
              { phone: { contains: query.search } },
              { email: { contains: query.search, mode: "insensitive" as const } },
              { city: { contains: query.search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
  }

  convert(id: string, dto: ConvertLeadDto, actorId: string) {
    return this.prisma.$transaction(tx => convertLead(tx, id, dto, actorId), { isolationLevel: "Serializable" });
  }

  async findAll(query: LeadQuery, dealsOnly = false) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "createdAt";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where = { ...this.where(query), ...(!dealsOnly && { NOT: { stage: "converted" } }) };

    const args = {
      where,
      include: { owner: { select: { name: true } } },
      orderBy: [{ [sort]: direction }, { id: "asc" }],
      skip,
      take,
    } satisfies Prisma.LeadFindManyArgs;
    const [rows, total] = await this.prisma.$transaction([
      dealsOnly ? this.prisma.deal.findMany(args) : this.prisma.lead.findMany(args),
      dealsOnly ? this.prisma.deal.count({ where }) : this.prisma.lead.count({ where }),
    ]);

    return paginate(rows.map(mapLead), total, page, pageSize);
  }

  async forecastTargets(query: ForecastTargetQueryDto) {
    return this.prisma.salesForecastTarget.findMany({
      where: { period: query.period, periodStart: query.periodStart },
      select: { ownerId: true, amount: true },
    });
  }

  async saveForecastTarget({ amount, ...key }: SaveForecastTargetDto) {
    if (key.period === "month" && !key.ownerId) {
      throw new BadRequestException("Set the team monthly target in Data & metrics");
    }
    if (key.period === "quarter" && (Number(key.periodStart.slice(5)) - 1) % 3 !== 0) {
      throw new BadRequestException("Select the first month of a calendar quarter");
    }
    return this.prisma.salesForecastTarget.upsert({
      where: { period_periodStart_ownerId: key },
      create: { ...key, amount },
      update: { amount },
      select: { ownerId: true, amount: true },
    });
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

  async findOne(id: string, dealsOnly = false): Promise<Lead> {
    const records = dealsOnly ? this.prisma.deal : this.prisma.lead;
    const args = { where: { id }, include: { owner: { select: { name: true } } } } satisfies Prisma.LeadFindUniqueArgs;
    const row = await (dealsOnly ? this.prisma.deal.findUnique(args) : this.prisma.lead.findUnique(args));
    if (!row || (!dealsOnly && row.stage === "converted")) throw new NotFoundException(dealsOnly ? "Deal not found" : "Lead not found");
    return mapLead(row);
  }

  async create(dto: CreateLeadDto, userId: string, ownerId = userId, dealsOnly = false, links: { contactId?: string; companyId?: string; lineItems?: { productId: string; quantity: number }[] } = {}): Promise<Lead> {
    const count = await (dealsOnly ? this.prisma.deal.count() : this.prisma.lead.count());
    const expected = dto.expectedCloseAt
      ? new Date(dto.expectedCloseAt)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const args = {
      data: {
        name: dto.name,
        company: dto.company,
        email: dto.email?.trim().toLowerCase() ?? "",
        phone: dto.phone ?? "",
        details: dto.details || links.lineItems?.length || links.contactId || links.companyId ? {
          ...(links.contactId && { linkedContactIds: [links.contactId] }),
          ...(links.companyId && { linkedCompanyIds: [links.companyId] }),
          ...dto.details,
          address: dto.details?.address ? { ...dto.details.address } : undefined,
          deal: dto.details?.deal ? { ...dto.details.deal } : undefined,
        } : undefined,
        stage: dto.stage ?? "new",
        actualCloseAt: dealsOnly && dto.stage === "won" ? new Date() : undefined,
        source: dto.source,
        value: dto.value,
        probability: dto.probability === undefined ? 20 : dto.probability,
        city: dto.city ?? "",
        expectedCloseAt: expected,
        tags: dto.tags ?? [],
        notes: dto.notes,
        ownerId,
        accent: ACCENTS[count % ACCENTS.length],
        initials: initialsOf(dto.name),
      },
      include: { owner: { select: { name: true } } },
    } satisfies Prisma.LeadCreateArgs;
    const row = await this.prisma.$transaction(async (tx) => {
      if (links.contactId && !await tx.customer.findUnique({ where: { id: links.contactId }, select: { id: true } }))
        throw new BadRequestException("Contact unavailable.");
      if (links.companyId && !await tx.businessAccount.findUnique({ where: { id: links.companyId }, select: { id: true } }))
        throw new BadRequestException("Company unavailable.");
      if (dealsOnly && links.lineItems?.length) {
        const ids = links.lineItems.map(line => line.productId);
        if (new Set(ids).size !== ids.length) throw new BadRequestException("Choose a different product for each line.");
        const products = await tx.product.findMany({
          where: { id: { in: ids }, status: "active" }, select: { id: true, name: true },
        });
        if (products.length !== ids.length) throw new BadRequestException("Choose active products for all line items.");
        const names = new Map(products.map(product => [product.id, product.name]));
        const lineItems = links.lineItems.map(({ productId, quantity }) => ({ productId, quantity, name: names.get(productId)! }));
        const first = lineItems[0];
        Object.assign(args.data.details!, { lineItems, requestedProductId: first.productId,
          requestedItem: first.name, requestedQuantity: first.quantity });
      } else if (dealsOnly && dto.details?.requestedProductId) {
        const product = await tx.product.findUnique({ where: { id: dto.details.requestedProductId }, select: { status: true } });
        if (product?.status !== "active" || !dto.details.requestedQuantity) throw new BadRequestException("Choose an active line item and quantity.");
      }
      const rule = dealsOnly || dto.ownerId ? null
        : await tx.automationWorkflow.findFirst({ where: { enabled: true, source: dto.source } })
          ?? await tx.automationWorkflow.findFirst({ where: { enabled: true, source: "any" } });
      const assignee = rule ? await tx.user.findFirst({
        where: { id: rule.assigneeId, role: "sales" }, select: { id: true, name: true },
      }) : null;
      const row = dealsOnly ? await tx.deal.create(args)
        : await tx.lead.create({ ...args, data: { ...args.data, ownerId: assignee?.id ?? ownerId } });
      if (!dealsOnly && dto.details?.requestedItem) await this.notifyInventory(tx, row, dto.details);

      if (!dealsOnly) {
        await tx.activity.create({
          data: {
            kind: "lead",
            title: "New lead captured",
            detail: [row.name, row.city, dto.source === "unknown" ? "" : dto.source].filter(Boolean).join(" · "),
            actor: "API",
            actorId: userId,
            href: `/leads/${row.id}`,
          },
        });
      }
      if (rule) {
        await tx.automationRun.create({ data: {
          workflowId: rule.id, workflowName: rule.name, leadId: row.id, actorId: userId,
          status: assignee ? "completed" : "failed",
          detail: assignee ? `Assigned to ${assignee.name}` : "The Sales assignee was unavailable.",
        } });
      }
      return row;
    });

    return mapLead(row);
  }

  async update(id: string, dto: UpdateLeadDto, dealsOnly = false, actor?: { id: string; name: string }): Promise<Lead> {
    const current = await this.findOne(id, dealsOnly);
    const { details, ...changes } = dto;
    const detailPatch = details
      ? Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined))
      : undefined;
    const args = {
      where: { id },
      include: { owner: { select: { name: true } } },
      data: {
        ...changes,
        ...(detailPatch ? { details: { ...current.details, ...detailPatch } as Prisma.InputJsonObject } : {}),
        ...(dealsOnly && dto.stage && dto.stage !== current.stage ? { actualCloseAt: dto.stage === "won" ? new Date() : null } : {}),
        ...(dto.ownerId === "" ? { ownerId: null } : {}),
        ...(dto.email ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.expectedCloseAt ? { expectedCloseAt: new Date(dto.expectedCloseAt) } : {}),
        ...(dto.name ? { initials: initialsOf(dto.name) } : {}),
      },
    } satisfies Prisma.LeadUpdateArgs;
    if (dealsOnly && actor && dto.stage && dto.stage !== current.stage) {
      const labels = { new: "New (Lead In)", qualified: "Qualified", contacted: "Contacted (Lead In)", proposal: "Proposal",
        negotiation: "Negotiation", won: "Won", lost: "Lost" };
      const stage = dto.stage;
      return this.prisma.$transaction(async tx => {
        const updated = await tx.deal.update({ ...args, where: { id, stage: current.stage } });
        await tx.activity.create({ data: {
          kind: "sales-activity:note", title: "Stage moved to " + labels[stage],
          detail: labels[current.stage] + " to " + labels[stage],
          href: "/deals/" + id, actorId: actor.id, actor: actor.name,
        } });
        return mapLead(updated);
      });
    }
    const row = await (dealsOnly ? this.prisma.deal.update(args) : this.prisma.lead.update({ ...args, where: { id, stage: { not: "converted" } } }));
    return mapLead(row);
  }

  async associate(id: string, source: "lead" | "deal", kind: "contact" | "company", recordId: string) {
    return this.prisma.$transaction(async (tx) => {
      const target = kind === "contact"
        ? await tx.customer.findUnique({ where: { id: recordId, status: { not: "archived" } }, select: { id: true } })
        : await tx.businessAccount.findUnique({ where: { id: recordId }, select: { id: true } });
      if (!target) throw new NotFoundException("Associated record not found.");
      const query = { where: { id }, select: { details: true } };
      const row = source === "deal" ? await tx.deal.findUnique(query) : await tx.lead.findUnique({ ...query, where: { id, stage: { not: "converted" } } });
      if (!row) throw new NotFoundException("Deal not found.");
      const details = (row.details ?? {}) as Prisma.JsonObject;
      const key = kind === "contact" ? "linkedContactIds" : "linkedCompanyIds";
      const previous = details[key];
      const ids = [...new Set([...(Array.isArray(previous) ? previous : []), recordId])];
      const args = {
        where: { id }, include: { owner: { select: { name: true } } },
        data: { details: { ...details, [key]: ids } },
      };
      return mapLead(source === "deal" ? await tx.deal.update(args) : await tx.lead.update(args));
    }, { isolationLevel: "Serializable" });
  }

  async addDealNote(id: string, note: string) {
    const updated = await this.prisma.$executeRaw`
      UPDATE deals
      SET notes = concat_ws(E'\\n\\n', NULLIF(notes, ''), ${note}),
          "updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
      WHERE id = ${id}
    `;
    if (!updated) throw new NotFoundException("Deal not found");
    return this.findOne(id, true);
  }

  async removeDeal(id: string) {
    const result = await this.prisma.deal.deleteMany({ where: { id } });
    if (!result.count) throw new NotFoundException("Deal not found");
    return { id, deleted: true };
  }

  async remove(id: string) {
    const result = await this.prisma.lead.deleteMany({ where: { id, stage: { not: "converted" } } });
    if (!result.count) throw new NotFoundException("Lead not found");
    return { id, deleted: true };
  }
}
