import { Type, Transform } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsObject, IsOptional,
  IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from "class-validator";
import type { PurchaseOrderDraft, PurchaseOrderStatus } from "@herbal/types";

class PurchaseOrderItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  productId!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  unitCost!: number;
}

export class CreatePurchaseOrderDto implements PurchaseOrderDraft {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  supplier!: string;

  @IsIn(["draft", "ordered"] satisfies PurchaseOrderStatus[])
  status!: PurchaseOrderStatus;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  expectedOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderItemDto)
  items!: PurchaseOrderItemDto[];
}
