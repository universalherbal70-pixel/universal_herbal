import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { chemicalProductCategories, chemicalProductForms, legacyProductCategories, legacyProductForms, type ProductCategory, type ProductForm } from "@herbal/types";

const CATEGORIES = [...chemicalProductCategories.map(({ id }) => id), ...legacyProductCategories];
const FORMS = [...chemicalProductForms, ...legacyProductForms];
const STATUSES = ["active", "draft", "archived"] as const;

class ChemicalSampleFields {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  chemicalName?: string;

  @IsOptional()
  @Matches(/^\d{2,7}-\d{2}-\d$/)
  casNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  grade?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lotNumber?: string | null;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ["http", "https"], disallow_auth: true })
  @MaxLength(2000)
  sdsUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  brand?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  principal?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  inciName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  packaging?: string | null;
}

export class CreateProductDto extends ChemicalSampleFields {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  botanicalName?: string;

  @IsString()
  @MinLength(3)
  sku!: string;

  @IsIn(CATEGORIES)
  category!: ProductCategory;

  @IsIn(FORMS)
  form!: ProductForm;

  @IsInt()
  @Min(0)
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

export class UpdateProductDto extends ChemicalSampleFields {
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
  @Min(0)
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
