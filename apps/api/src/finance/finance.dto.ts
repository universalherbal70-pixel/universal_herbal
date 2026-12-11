import { Type } from "class-transformer";
import { ArrayNotEmpty, IsArray, ValidateNested, IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

export class FinanceDraftDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueOn!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  totalCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  gstCents?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class CreateFinanceDraftDto extends FinanceDraftDto {
  @IsIn(["invoice", "bill"])
  kind!: "invoice" | "bill";

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  orderId!: string;
}

export class RecordFinancePaymentDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  amountCents!: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  paidOn!: string;

  @IsIn(["bank-transfer", "upi", "card", "cash", "cheque", "other"])
  method!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(150)
  reference!: string;
}

class ReceivedLineDto {
  @IsString()
  @Matches(/\S/)
  itemId!: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  quantity!: number;
}

export class RecordFinanceReceiptDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ReceivedLineDto)
  lines!: ReceivedLineDto[];
}

export class GoodsReceiptDetailsDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(160)
  transporter!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  receiptNumber!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  receivedOn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class GoodsReceiptDto extends GoodsReceiptDetailsDto implements RecordFinanceReceiptDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ReceivedLineDto)
  lines!: ReceivedLineDto[];
}

export class RecordFinanceCreditDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  amountCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  gstCents?: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  reason!: string;
}
