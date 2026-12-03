import { Type } from "class-transformer";
import { IsEmail, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { customerTypes, type CustomerType } from "@herbal/types";
import { ContactAddressDto } from "../customers/dto/customer.dto";

export class CreateBusinessAccountDto {
  @IsString()
  @Matches(/\S/, { message: "Enter the account name." })
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  site?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  industry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  rating?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  fax?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  ticker?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  ownership?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  sicCode?: string;

  @IsOptional()
  @IsIn(customerTypes)
  type?: CustomerType;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  website?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999_999)
  annualRevenue?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  employees?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  billingAddress?: ContactAddressDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  shippingAddress?: ContactAddressDto;
}

export class UpdateBusinessAccountDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: "Enter the account name." })
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  site?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  industry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  rating?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  fax?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  ticker?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  ownership?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  sicCode?: string;

  @IsOptional()
  @ValidateIf((_dto, value) => value !== "")
  @IsIn(customerTypes)
  type?: CustomerType;

  @IsOptional()
  @ValidateIf((_dto, value) => value !== "")
  @IsEmail()
  email?: string;

  @IsOptional()
  @ValidateIf((_dto, value) => value !== "")
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  website?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999_999)
  annualRevenue?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  employees?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  billingAddress?: ContactAddressDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  shippingAddress?: ContactAddressDto;
}
