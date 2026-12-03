import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Customer } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { customerOrderHistory, mapCustomer } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateCustomerDto, UpdateCustomerDto } from "./dto/customer.dto";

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

  private where(query: CustomerQuery): Prisma.CustomerWhereInput {
    return {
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
    const row = await this.prisma.customer.findUnique({ where: { id }, include: customerOrderHistory });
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

  async update(id: string, dto: UpdateCustomerDto): Promise<Customer> {
    await this.findOne(id);
    try {
      const row = await this.prisma.customer.update({
        where: { id },
        include: customerOrderHistory,
        data: {
          ...dto,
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
