import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import type { BusinessAddress, DealDetails, LeadSource, LeadStage } from "@herbal/types";

const STAGES: LeadStage[] = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
];
const SOURCES: LeadSource[] = [
  "unknown",
  "website",
  "referral",
  "instagram",
  "expo",
  "whatsapp",
  "cold-call",
  "marketplace",
];

class DealDetailsDto {
  @IsOptional() @IsIn(["Low", "Medium", "High"])
  priority?: DealDetails["priority"];

  @IsOptional() @IsBoolean()
  contactTimeline?: boolean;

  @IsOptional() @IsBoolean()
  companyTimeline?: boolean;

  @IsOptional()
  @IsIn(["new-business", "existing-business"])
  type?: DealDetails["type"];

  @IsOptional()
  @IsString()
  @MaxLength(240)
  nextStep?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  campaignSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string;
}

class LeadAddressDto implements Omit<BusinessAddress, "latitude" | "longitude"> {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  building?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  line1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  postalCode?: string;
}

class LeadDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(240)
  requestedItem?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedProductId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  requestedQuantity?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DealDetailsDto)
  deal?: DealDetailsDto;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  salutation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  mobile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  industry?: string;

  @IsOptional()
  @ValidateIf((_lead, website) => website !== "")
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  website?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  employees?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999_999)
  annualRevenue?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LeadAddressDto)
  address?: LeadAddressDto;
}

export class CreateLeadDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @ValidateIf((_lead, email) => email !== "")
  @IsEmail()
  email?: string;

  @IsOptional()
  @ValidateIf((_lead, phone) => phone !== "")
  @IsString()
  @MinLength(8)
  phone?: string;

  @IsOptional()
  @IsIn(STAGES)
  stage?: LeadStage;

  @IsIn(SOURCES)
  source!: LeadSource;

  @IsInt()
  @Min(0)
  value!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  probability?: number | null;

  @IsOptional()
  @ValidateIf((_lead, city) => city !== "")
  @IsString()
  @MinLength(2)
  city?: string;

  @IsOptional()
  @IsString()
  ownerId?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LeadDetailsDto)
  details?: LeadDetailsDto;

  @IsOptional()
  @IsDateString({ strict: true })
  expectedCloseAt?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateLeadDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LeadDetailsDto)
  details?: LeadDetailsDto;

  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @ValidateIf((_lead, email) => email !== "")
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(STAGES)
  stage?: LeadStage;

  @IsOptional()
  @IsIn(SOURCES)
  source?: LeadSource;

  @IsOptional()
  @IsInt()
  @Min(0)
  value?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  probability?: number | null;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  expectedCloseAt?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  ownerId?: string;
}
