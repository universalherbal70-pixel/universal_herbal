import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, Max, ValidateNested } from "class-validator";
import { productReturnKinds, type ProductReturnKind } from "@herbal/types";

class ReturnLineDto {
  @Matches(/\S/)
  @MaxLength(100)
  productId!: string;

  @Matches(/\S/)
  @MaxLength(120)
  batch!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;
}

export class CreateProductReturnDto {
  @IsUUID()
  requestId!: string;

  @IsIn(productReturnKinds)
  kind!: ProductReturnKind;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  returnedOn!: string;

  @Matches(/\S/)
  @MaxLength(160)
  party!: string;

  @Matches(/\S/)
  @MaxLength(120)
  warehouse!: string;

  @Matches(/\S/)
  @MaxLength(160)
  originalDocument!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  linkedDocumentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines!: ReturnLineDto[];
}

export class ProductReturnStatusDto {
  @IsString()
  @MaxLength(50)
  stockStatus!: string;

  @IsString()
  @MaxLength(50)
  creditStatus!: string;
}
