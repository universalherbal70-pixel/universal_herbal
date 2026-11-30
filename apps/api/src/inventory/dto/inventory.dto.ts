import { IsInt, IsOptional, IsString, Min, MinLength } from "class-validator";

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
