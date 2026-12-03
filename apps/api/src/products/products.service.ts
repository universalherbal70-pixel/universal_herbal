import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Product } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { mapProduct } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateProductDto, UpdateProductDto } from "./dto/product.dto";

export interface ProductQuery extends PageQuery {
  category?: string;
  status?: string;
}

const CATEGORY_ACCENTS: Record<string, [string, string]> = {
  adaptogens: ["#2F7A54", "#8FC7A8"],
  immunity: ["#C58A2C", "#F0C97A"],
  digestive: ["#7A8F3C", "#C4D68A"],
  "skin-hair": ["#B06A6A", "#E8B4B4"],
  women: ["#A06B9A", "#D6AFD1"],
  mens: ["#4E7A8A", "#A5C6D2"],
  bulk: ["#8A7A5A", "#CFC1A3"],
};

const SORTS = new Set(["name", "price", "stock", "soldThisMonth", "rating", "createdAt"]);

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: ProductQuery): Prisma.ProductWhereInput {
    return {
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { botanicalName: { contains: query.search, mode: "insensitive" } },
              { sku: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
  }

  async findAll(query: ProductQuery) {
    const { page, pageSize, skip, take } = pageParams(query);
    const sort = query.sort && SORTS.has(query.sort) ? query.sort : "soldThisMonth";
    const direction = query.direction === "asc" ? "asc" : "desc";
    const where = this.where(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({ where, orderBy: [{ [sort]: direction }, { id: "asc" }], skip, take }),
      this.prisma.product.count({ where }),
    ]);

    return paginate(rows.map(mapProduct), total, page, pageSize);
  }

  async findOne(id: string): Promise<Product> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Product not found");
    return mapProduct(row);
  }

  async create(dto: CreateProductDto): Promise<Product> {
    try {
      const row = await this.prisma.product.create({
        data: {
          ...dto,
          status: dto.status ?? "active",
          benefits: dto.benefits ?? [],
          accent: CATEGORY_ACCENTS[dto.category] ?? ["#3F7D5B", "#C58A2C"],
        },
      });

      if (row.stock > 0) {
        await this.prisma.inventoryMovement.create({
          data: {
            productId: row.id,
            type: "in",
            quantity: row.stock,
            reference: "Opening stock",
            warehouse: row.warehouse,
            createdBy: "API",
          },
        });
      }

      return mapProduct(row);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("A product with this SKU already exists");
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    await this.findOne(id);
    try {
      const row = await this.prisma.product.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.category ? { accent: CATEGORY_ACCENTS[dto.category] ?? undefined } : {}),
        },
      });
      return mapProduct(row);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("A product with this SKU already exists");
      }
      throw error;
    }
  }

  async remove(id: string) {
    try {
      const result = await this.prisma.product.deleteMany({ where: { id } });
      if (!result.count) throw new NotFoundException("Product not found");
      return { id, deleted: true };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2003") throw error;
      const result = await this.prisma.product.updateMany({ where: { id }, data: { status: "archived" } });
      if (!result.count) throw new NotFoundException("Product not found");
      return { id, archived: true };
    }
  }
}
