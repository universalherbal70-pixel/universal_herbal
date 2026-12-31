import {
  IsArray,
  IsEmail,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import type { LeadSource } from "@herbal/types";
import { customerTypes, type CustomerStatus, type CustomerType } from "@herbal/types";

const STATUSES: CustomerStatus[] = ["active", "vip", "at-risk", "new", "inactive"];

export class ContactAddressDto {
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

export class CustomerContactDetailsDto {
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
  @MaxLength(140)
  vendorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  otherPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  homePhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  mobile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  fax?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assistant?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  assistantPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  mailingBuilding?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(["unknown", "website", "referral", "instagram", "expo", "whatsapp", "cold-call", "marketplace"])
  leadSource?: LeadSource;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  mailingLatitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  mailingLongitude?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => ContactAddressDto)
  otherAddress?: ContactAddressDto;
}

export class CreateCustomerDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  linkCompanyId?: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @ValidateIf((_customer, website) => website !== "")
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  website?: string;

  @IsOptional()
  @IsString()
  ownerId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CustomerContactDetailsDto)
  contactDetails?: CustomerContactDetailsDto;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  phone!: string;

  @IsIn(customerTypes)
  type!: CustomerType;

  @IsOptional()
  @IsIn(STATUSES)
  status?: CustomerStatus;

  @IsString()
  @MinLength(2)
  city!: string;

  @IsString()
  @MinLength(2)
  state!: string;

  @IsOptional()
  @IsString()
  line1?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  unlinkCompanyId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CustomerContactDetailsDto)
  contactDetails?: CustomerContactDetailsDto;

  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  linkCompanyId?: string;


  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @ValidateIf((_customer, website) => website !== "")
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  website?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  phone?: string;

  @IsOptional()
  @IsIn(customerTypes)
  type?: CustomerType;

  @IsOptional()
  @IsIn(STATUSES)
  status?: CustomerStatus;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  line1?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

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

export class UpdateCustomerCompanyDto {
  @IsString()
  @MaxLength(240)
  @Matches(/\S/)
  currentName!: string;

  @ValidateIf((_dto, value) => value !== null)
  @IsString()
  @MaxLength(240)
  @Matches(/\S/)
  name!: string | null;
}
