import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { chemicalProductCategories, chemicalProductForms, isChemicalCategory, type Product } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { mapProduct } from "../common/mappers";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { CreateProductDto, UpdateProductDto } from "./dto/product.dto";

export interface ProductQuery extends PageQuery {
  category?: string;
  status?: string;
}

const CATEGORY_ACCENTS = new Map(chemicalProductCategories.map(({ id, accent, tint }) => [id as string, [accent, tint]]));
const defaultAccent = ["#28586e", "#acd6e2"];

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
              { chemicalName: { contains: query.search, mode: "insensitive" } },
              { casNumber: { contains: query.search, mode: "insensitive" } },
              { lotNumber: { contains: query.search, mode: "insensitive" } },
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
    if (isChemicalCategory(dto.category) ? !dto.chemicalName?.trim() : !dto.botanicalName?.trim()) {
      throw new BadRequestException("Enter the sample identification name.");
    }
    if (isChemicalCategory(dto.category) && !chemicalProductForms.some((form) => form === dto.form)) {
      throw new BadRequestException("Choose a chemical sample form.");
    }
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            ...dto,
            botanicalName: dto.botanicalName ?? "",
            status: dto.status ?? "active",
            benefits: dto.benefits ?? [],
            accent: CATEGORY_ACCENTS.get(dto.category) ?? defaultAccent,
          },
        });

        if (product.stock > 0) {
          await tx.inventoryMovement.create({
            data: {
              productId: product.id,
              type: "in",
              quantity: product.stock,
              reference: "Opening stock",
              warehouse: product.warehouse,
              createdBy: "API",
            },
          });
        }

        return product;
      });

      return mapProduct(row);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("A product with this SKU already exists");
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const current = await this.findOne(id);
    if (isChemicalCategory(dto.category ?? current.category) && !(dto.chemicalName ?? current.chemicalName)?.trim()) {
      throw new BadRequestException("Enter the chemical name.");
    }
    if (isChemicalCategory(dto.category ?? current.category) && !chemicalProductForms.some((form) => form === (dto.form ?? current.form))) {
      throw new BadRequestException("Choose a chemical sample form.");
    }
    try {
      const row = await this.prisma.product.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.category ? { accent: CATEGORY_ACCENTS.get(dto.category) } : {}),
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
