import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from "class-validator";
import type { ProductCategory, ProductForm } from "@herbal/types";

const CATEGORIES: ProductCategory[] = [
  "adaptogens",
  "immunity",
  "digestive",
  "skin-hair",
  "women",
  "mens",
  "bulk",
];
const FORMS: ProductForm[] = ["capsules", "powder", "tincture", "tea", "oil", "syrup"];
const STATUSES = ["active", "draft", "archived"] as const;

export class CreateProductDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(2)
  botanicalName!: string;

  @IsString()
  @MinLength(3)
  sku!: string;

  @IsIn(CATEGORIES)
  category!: ProductCategory;

  @IsIn(FORMS)
  form!: ProductForm;

  @IsInt()
  @Min(1)
  price!: number;

  @IsInt()
  @Min(0)
  cost!: number;

  @IsInt()
  @Min(0)
  stock!: number;

  @IsInt()
  @Min(0)
  reorderLevel!: number;

  @IsString()
  @MinLength(1)
  warehouse!: string;

  @IsString()
  @MinLength(10)
  description!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benefits?: string[];

  @IsString()
  @MinLength(1)
  unit!: string;

  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  botanicalName?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsIn(CATEGORIES)
  category?: ProductCategory;

  @IsOptional()
  @IsIn(FORMS)
  form?: ProductForm;

  @IsOptional()
  @IsInt()
  @Min(1)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  cost?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  reorderLevel?: number;

  @IsOptional()
  @IsString()
  warehouse?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benefits?: string[];

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];
}
