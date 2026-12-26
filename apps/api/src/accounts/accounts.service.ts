import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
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

  async list(query: PageQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const [accounts, total] = await this.prisma.$transaction([
      this.prisma.businessAccount.findMany({ include, skip, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      this.prisma.businessAccount.count(),
    ]);
    return paginate(accounts.map(mapAccount), total, page, pageSize);
  }

  async findOne(id: string) {
    const account = await this.prisma.businessAccount.findUnique({ where: { id }, include });
    if (!account) throw new NotFoundException("Account not found");
    return mapAccount(account);
  }

  async create(dto: CreateBusinessAccountDto, userId: string) {
    const ownerId = dto.ownerId || userId;
    if (ownerId !== userId) {
      await this.users.requireAdmin(userId);
      await this.users.findOne(ownerId, true);
    }
    const { billingAddress, shippingAddress, ...fields } = dto;
    try {
      const account = await this.prisma.businessAccount.create({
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
      return mapAccount(account);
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
    const result = await this.prisma.businessAccount.deleteMany({ where: { id } });
    if (!result.count) throw new NotFoundException("Account not found");
    return { id, deleted: true };
  }
}
