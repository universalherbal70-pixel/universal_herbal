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

export class EditStockMovementDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reference!: string;
}

export class RenameWarehouseEntryDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  label!: string;
}

export class TransferWarehouseStockDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  productId!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  origin!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  destination!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reference!: string;
}

export class SaveWarehouseConditionDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  location!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  requirement!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
