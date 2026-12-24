import { Type } from "class-transformer";
import { IsDateString, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import type { LeadStage } from "@herbal/types";

class ContactConversion {
  @IsOptional() @IsString() existingId?: string;
  @Matches(/\S/) @MaxLength(200) name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(120) title?: string;
}

class AccountConversion {
  @IsOptional() @IsString() existingId?: string;
  @Matches(/\S/) @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(100) industry?: string;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) employees?: number;
  @IsOptional() @IsString() ownerId?: string;
}

class DealConversion {
  @Matches(/\S/) @MaxLength(200) name!: string;
  @IsIn(["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"])
  stage!: LeadStage;
  @IsInt() @Min(0) @Max(2147483647) value!: number;
  @IsDateString({ strict: true }) expectedCloseAt!: string;
}

export class ConvertLeadDto {
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ContactConversion)
  contact?: ContactConversion;

  @IsOptional() @IsObject() @ValidateNested() @Type(() => AccountConversion)
  account?: AccountConversion;

  @IsOptional() @IsObject() @ValidateNested() @Type(() => DealConversion)
  deal?: DealConversion;
}
