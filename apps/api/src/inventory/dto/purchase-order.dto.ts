import { Type, Transform } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsNumber, IsObject, IsOptional,
  IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from "class-validator";
import type { PurchaseOrderAddress, PurchaseOrderDetails, PurchaseOrderDraft, PurchaseOrderStatus } from "@herbal/types";

class PurchaseOrderAddressDto implements PurchaseOrderAddress {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  building?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  street?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  postalCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

class PurchaseOrderDetailsDto implements PurchaseOrderDetails {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  owner?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  requisitionNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  carrier?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  orderDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  exciseDuty?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  salesCommission?: number;

  @IsOptional()
  @IsInt()
  @Min(-2_147_483_647)
  @Max(2_147_483_647)
  adjustment?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PurchaseOrderAddressDto)
  billingAddress?: PurchaseOrderAddressDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PurchaseOrderAddressDto)
  shippingAddress?: PurchaseOrderAddressDto;
}

class PurchaseOrderItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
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

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PurchaseOrderDetailsDto)
  details?: PurchaseOrderDetailsDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderItemDto)
  items!: PurchaseOrderItemDto[];
}
