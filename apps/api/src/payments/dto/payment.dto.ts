import { IsIn, IsInt, IsOptional, IsString, Min, MinLength } from "class-validator";
import type { PaymentMethod } from "@herbal/types";

const METHODS: PaymentMethod[] = ["upi", "card", "bank-transfer", "cash", "cod"];

export class RecordPaymentDto {
  @IsInt()
  @Min(1)
  amount!: number;

  @IsIn(METHODS)
  method!: PaymentMethod;

  @IsOptional()
  @IsString()
  @MinLength(2)
  reference?: string;
}
