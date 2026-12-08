import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsDefined, IsIn, IsInt, IsISO8601, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import type { InvoiceInput, InvoiceLineInput, InvoiceStatus } from "@herbal/types";
import { ContactAddressDto } from "../../customers/dto/customer.dto";

class InvoiceLineDto implements InvoiceLineInput {
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  productId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  unitPrice!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  discount!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  tax!: number;
}

export class CreateInvoiceDto implements InvoiceInput {
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  accountName!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  invoiceDate!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  salesCommission?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(2_147_483_647)
  exciseDuty?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  dealName?: string;

  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  orderId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  purchaseOrder?: string;

  @IsIn(["created", "draft", "sent", "paid", "cancelled"] satisfies InvoiceStatus[])
  status!: InvoiceStatus;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  billingAddress!: ContactAddressDto;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  shippingAddress!: ContactAddressDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines?: InvoiceLineDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-2_147_483_647)
  @Max(2_147_483_647)
  adjustment?: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  terms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}
