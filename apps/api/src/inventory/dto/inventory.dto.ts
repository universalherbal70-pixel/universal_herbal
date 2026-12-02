import { Transform } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";

export class RestockDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsString()
  @MinLength(1)
  warehouse!: string;

  @IsString()
  @MinLength(2)
  reference!: string;
}

export class AdjustStockDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsInt()
  quantity!: number;

  @IsString()
  @MinLength(1)
  warehouse!: string;

  @IsString()
  @MinLength(2)
  reference!: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class SetStockDto {
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  quantity!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  expectedQuantity!: number;

  @IsString()
  expectedWarehouse!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reference!: string;
}
