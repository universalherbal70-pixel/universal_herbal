import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { CompanyDirectoryEntry, Customer } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { customerOrderHistory, mapCustomer } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateCustomerDto, UpdateCustomerCompanyDto, UpdateCustomerDto } from "./dto/customer.dto";

export interface CustomerQuery extends PageQuery {
  status?: string;
  type?: string;
  ownerId?: string;
}

const ACCENTS = ["#3F7D5B", "#C58A2C", "#A06B9A", "#3E7CB1", "#B06A6A", "#7A8F3C"];

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

const SORTS = new Set(["name", "lifetimeValue", "ordersCount", "lastOrderAt", "createdAt"]);

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  listCompanies() {
    return this.prisma.$queryRaw<CompanyDirectoryEntry[]>`
      SELECT id, name, contacts FROM public.companies ORDER BY name, id
    `;
  }

  private where(query: CustomerQuery): Prisma.CustomerWhereInput {
    return {
      // Anonymized order references are excluded from the CRM directory.
      NOT: { status: "archived" },
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { company: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
              { city: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };
  }

  async findAll(query: CustomerQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "createdAt";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where = this.where(query);
    const orderBy: Prisma.CustomerOrderByWithRelationInput = sort === "ordersCount"
      ? { orders: { _count: direction } }
      : { [sort]: direction };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: [orderBy, { id: "asc" }],
        include: customerOrderHistory,
        skip,
        take,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return paginate(rows.map(mapCustomer), total, page, pageSize);
  }

  async findOne(id: string): Promise<Customer> {
    const row = await this.prisma.customer.findUnique({ where: { id, status: { not: "archived" } }, include: customerOrderHistory });
    if (!row) throw new NotFoundException("Customer not found");
    return mapCustomer(row);
  }

  async findOrders(id: string) {
    await this.findOne(id);
    return this.prisma.order.findMany({
      where: { customerId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  }

  async create(dto: CreateCustomerDto, userId: string, ownerId = userId): Promise<Customer> {
    const count = await this.prisma.customer.count();
    try {
      const row = await this.prisma.customer.create({
        include: customerOrderHistory,
        data: {
          name: dto.name,
          company: dto.company,
          website: dto.website || null,
          contactDetails: dto.contactDetails ? { ...dto.contactDetails, otherAddress: dto.contactDetails.otherAddress ? { ...dto.contactDetails.otherAddress } : undefined } : undefined,
          email: dto.email.trim().toLowerCase(),
          phone: dto.phone,
          type: dto.type,
          status: dto.status ?? "new",
          city: dto.city,
          state: dto.state,
          line1: dto.line1 ?? "",
          postalCode: dto.postalCode ?? "",
          country: dto.country ?? "India",
          tags: dto.tags ?? [],
          notes: dto.notes,
          ownerId,
          accent: ACCENTS[count % ACCENTS.length],
          initials: initialsOf(dto.name),
        },
      });

      await this.prisma.activity.create({
        data: {
          kind: "customer",
          title: "New customer added",
          detail: `${row.name}${row.company ? ` · ${row.company}` : ""}`,
          actor: "API",
          actorId: userId,
          href: `/customers/${row.id}`,
        },
      });

      return mapCustomer(row);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("A customer with this email already exists");
      }
      throw error;
    }
  }

  async updateCompany(dto: UpdateCustomerCompanyDto) {
    const currentName = dto.currentName.trim();
    const name = dto.name?.trim() ?? null;
    const normalizedCompany = Prisma.sql`lower(regexp_replace("company", '^[[:space:]]+|[[:space:]]+$', '', 'g'))`;
    return this.prisma.$transaction(async (tx) => {
      if (name && name.toLowerCase() !== currentName.toLowerCase()) {
        const [existing] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "customers" WHERE ${normalizedCompany} = lower(${name}) LIMIT 1
        `;
        if (existing) throw new ConflictException("A company with that name already exists.");
      }
      const affected = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "customers"
        SET "company" = ${name}::text, "updatedAt" = timezone('UTC', CURRENT_TIMESTAMP)
        WHERE ${normalizedCompany} = lower(${currentName})
        RETURNING "id"
      `;
      if (!affected.length) throw new NotFoundException("Company not found.");
      return { ids: affected.map(({ id }) => id), name };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<Customer> {
    const { linkCompanyId, ...patch } = dto;
    if (linkCompanyId) {
      return this.prisma.$transaction(async (tx) => {
        const company = await tx.businessAccount.findUnique({ where: { id: linkCompanyId }, select: { id: true } });
        if (!company) throw new NotFoundException("Company not found");
        const contact = await tx.customer.findUnique({
          where: { id, status: { not: "archived" } }, select: { contactDetails: true },
        });
        if (!contact) throw new NotFoundException("Customer not found");
        const details = (contact.contactDetails ?? {}) as Prisma.JsonObject;
        const ids = details.linkedCompanyIds;
        const linkedCompanyIds = [...new Set([...(Array.isArray(ids) ? ids : []), linkCompanyId])];
        return mapCustomer(await tx.customer.update({
          where: { id }, include: customerOrderHistory,
          data: { ...patch, contactDetails: { ...details, linkedCompanyIds } },
        }));
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    }
    await this.findOne(id);
    try {
      const row = await this.prisma.customer.update({
        where: { id },
        include: customerOrderHistory,
        data: {
          ...patch,
          ...(dto.website === "" ? { website: null } : {}),
          ...(dto.email ? { email: dto.email.trim().toLowerCase() } : {}),
          ...(dto.name ? { initials: initialsOf(dto.name) } : {}),
        },
      });
      return mapCustomer(row);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("A customer with this email already exists");
      }
      throw error;
    }
  }

  async remove(id: string) {
    try {
      const result = await this.prisma.customer.deleteMany({ where: { id } });
      if (!result.count) throw new NotFoundException("Customer not found");
      return { id, deleted: true };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new ConflictException("This customer has order history. Set their status to Inactive to keep those orders.");
      }
      throw error;
    }
  }
}
