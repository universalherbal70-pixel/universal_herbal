import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { mapLead } from "../common/mappers";
import { Prisma } from "@prisma/client";
import type { BusinessAccount, BusinessAddress, CustomerType } from "@herbal/types";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import type { CreateBusinessAccountDto, UpdateBusinessAccountDto } from "./accounts.dto";

const include = { owner: { select: { name: true } }, parent: { select: { name: true } } } satisfies Prisma.BusinessAccountInclude;

function mapAccount(row: Prisma.BusinessAccountGetPayload<{ include: typeof include }>): BusinessAccount {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    name: row.name,
    ownerId: row.ownerId ?? undefined,
    ownerName: row.owner?.name,
    parentId: row.parentId ?? undefined,
    parentName: row.parent?.name,
    site: row.site ?? undefined,
    number: row.number ?? undefined,
    type: (row.type as CustomerType | null) ?? undefined,
    industry: row.industry ?? undefined,
    annualRevenue: row.annualRevenue ?? undefined,
    rating: row.rating ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    fax: row.fax ?? undefined,
    website: row.website ?? undefined,
    ticker: row.ticker ?? undefined,
    ownership: row.ownership ?? undefined,
    employees: row.employees ?? undefined,
    sicCode: row.sicCode ?? undefined,
    billingAddress: (row.billingAddress as BusinessAddress | null) ?? undefined,
    shippingAddress: (row.shippingAddress as BusinessAddress | null) ?? undefined,
  };
}

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService, private readonly users: UsersService) {}

  async list(query: PageQuery & { type?: string; ownerId?: string }) {
    const term = query.search?.trim();
    const match = { contains: term, mode: "insensitive" } as const;
    const where: Prisma.BusinessAccountWhereInput = {
      ...(query.type && { type: query.type === "uncategorized" ? null : query.type }),
      ...(query.ownerId && { ownerId: query.ownerId === "unassigned" ? null : query.ownerId }),
      ...(term && { OR: [
        { name: match }, { email: match }, { phone: match }, { website: match },
        { number: match }, { owner: { name: match } },
      ] }),
    };
    const { page, pageSize, skip, take } = pageParams(query);
    const [accounts, total] = await this.prisma.$transaction([
      this.prisma.businessAccount.findMany({ where, include, skip, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      this.prisma.businessAccount.count({ where }),
    ]);
    return paginate(accounts.map(mapAccount), total, page, pageSize);
  }

  async findOne(id: string) {
    const account = await this.prisma.businessAccount.findUnique({ where: { id }, include });
    if (!account) throw new NotFoundException("Account not found");
    return mapAccount(account);
  }

  async create(dto: CreateBusinessAccountDto, userId: string, existingDealId?: string, customerId?: string) {
    const ownerId = dto.ownerId || userId;
    if (ownerId !== userId) {
      await this.users.requireAdmin(userId);
      await this.users.findOne(ownerId, true);
    }
    const { billingAddress, shippingAddress, ...fields } = dto;
    try {
      return await this.prisma.$transaction(async tx => {
        const account = await tx.businessAccount.create({
          include,
          data: {
            ...fields,
            name: dto.name.trim(),
            ownerId,
            parentId: dto.parentId || undefined,
            billingAddress: billingAddress ? { ...billingAddress } : undefined,
            shippingAddress: shippingAddress ? { ...shippingAddress } : undefined,
          },
        });
        const link = (value: Prisma.JsonValue) => {
          const details = (value ?? {}) as Prisma.JsonObject;
          const ids = details.linkedCompanyIds;
          return { ...details, linkedCompanyIds: [...(Array.isArray(ids) ? ids : []), account.id] };
        };
        if (customerId) {
          const contact = await tx.customer.findUnique({
            where: { id: customerId, status: { not: "archived" } }, select: { contactDetails: true },
          });
          if (!contact) throw new NotFoundException("Contact unavailable. Refresh the contact before creating a company.");
          await tx.customer.update({
            where: { id: customerId }, data: { contactDetails: link(contact.contactDetails) },
          });
        }
        if (existingDealId) {
          const deal = await tx.deal.findUnique({ where: { id: existingDealId }, select: { details: true } });
          if (!deal) throw new NotFoundException("Deal unavailable. Refresh the deal before creating a company.");
          const updated = await tx.deal.update({
            where: { id: existingDealId }, data: { details: link(deal.details) },
            include: { owner: { select: { name: true } } },
          });
          return { ...mapAccount(account), linkedDeal: mapLead(updated) };
        } else {
          await tx.deal.create({
            data: {
              name: account.name,
              company: account.name,
              ownerId,
              stage: "new",
              source: "unknown",
              email: account.email ?? "",
              phone: account.phone ?? "",
              city: billingAddress?.city ?? "",
              initials: account.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase(),
              expectedCloseAt: new Date(account.createdAt.getTime() + 30 * 86400000),
              probability: 20,
              details: { linkedCompanyIds: [account.id] },
            },
          });
        }
        return mapAccount(account);
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException("The selected owner or parent account is unavailable.");
      }
      throw error;
    }
  }

  private async assertParent(id: string, parentId: string) {
    if (parentId === id) {
      throw new BadRequestException("An account cannot be its own parent.");
    }
    const seen = new Set<string>();
    let cursor: string | null = parentId;
    while (cursor) {
      if (cursor === id) {
        throw new BadRequestException("An account cannot be a child of one of its own child accounts.");
      }
      if (seen.has(cursor)) break;
      seen.add(cursor);
      const parent: { parentId: string | null } | null = await this.prisma.businessAccount.findUnique({
        where: { id: cursor },
        select: { parentId: true },
      });
      if (!parent) throw new BadRequestException("The selected parent account is unavailable.");
      cursor = parent.parentId;
    }
  }

  async update(id: string, dto: UpdateBusinessAccountDto) {
    await this.findOne(id);
    if (dto.parentId) await this.assertParent(id, dto.parentId);
    if (dto.ownerId) await this.users.findOne(dto.ownerId);

    const name = dto.name?.trim();
    if (name !== undefined && !name) throw new BadRequestException("Enter the company name.");
    const text = (value: string | undefined) =>
      value === undefined ? undefined : value.trim() || null;

    try {
      const account = await this.prisma.businessAccount.update({
        where: { id },
        include,
        data: {
          name,
          ownerId: dto.ownerId === undefined ? undefined : dto.ownerId.trim() || null,
          parentId: dto.parentId === undefined ? undefined : dto.parentId.trim() || null,
          site: text(dto.site),
          number: text(dto.number),
          type: text(dto.type),
          industry: text(dto.industry),
          rating: text(dto.rating),
          phone: text(dto.phone),
          email: dto.email === undefined ? undefined : dto.email.trim().toLowerCase() || null,
          fax: text(dto.fax),
          website: text(dto.website),
          ticker: text(dto.ticker),
          ownership: text(dto.ownership),
          employees: dto.employees,
          sicCode: text(dto.sicCode),
          annualRevenue: dto.annualRevenue,
          billingAddress: dto.billingAddress === undefined ? undefined : { ...dto.billingAddress },
          shippingAddress: dto.shippingAddress === undefined ? undefined : { ...dto.shippingAddress },
        },
      });
      return mapAccount(account);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException("The selected owner or parent account is unavailable.");
      }
      throw error;
    }
  }

  async remove(id: string) {
    return this.prisma.$transaction(async tx => {
      const account = await tx.businessAccount.findUnique({ where: { id }, select: { name: true } });
      if (!account) throw new NotFoundException("Account not found");
      const contacts = await tx.customer.findMany({
        where: { contactDetails: { path: ["linkedCompanyIds"], array_contains: [id] } },
        select: { id: true, company: true, contactDetails: true },
      });
      for (const contact of contacts) {
        const details = contact.contactDetails as Prisma.JsonObject;
        const ids = details.linkedCompanyIds;
        if (!Array.isArray(ids)) continue;
        await tx.customer.update({
          where: { id: contact.id },
          data: {
            company: contact.company?.trim().toLowerCase() === account.name.trim().toLowerCase() ? null : undefined,
            contactDetails: { ...details, linkedCompanyIds: ids.filter(value => value !== id) },
          },
        });
      }
      await tx.businessAccount.delete({ where: { id } });
      return { id, deleted: true };
    }, { isolationLevel: "Serializable" });
  }
}
