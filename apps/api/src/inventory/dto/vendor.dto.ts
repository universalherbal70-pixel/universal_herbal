import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import type { VendorInput } from "@herbal/types";

export class CreateVendorDto implements VendorInput {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactName?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === "string" ? value.trim().toUpperCase() : value)
  @Matches(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/, { message: "Enter a valid 15-character GSTIN." })
  gstin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  paymentTerms?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  leadTimeDays?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class SupplierCatalogueGroupDto {
  @Matches(/\S/)
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(180)
  replacement?: string;
}
