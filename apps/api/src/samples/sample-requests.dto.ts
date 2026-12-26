import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsObject, ValidateNested, IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength } from "class-validator";
import { sampleConversionStatuses, sampleTrialStatuses, type SampleRequestInput } from "@herbal/types";

export class SampleDescriptionDto {
  @IsOptional() @IsString() @MaxLength(4000)
  discussion?: string | null;

  @IsOptional() @IsString() @MaxLength(4000)
  samplingNotes?: string | null;

  @IsOptional() @IsString() @MaxLength(4000)
  followUpNotes?: string | null;
}

class SampleRequestDetailsDto extends SampleDescriptionDto {
  @Matches(/\S/)
  @MaxLength(100)
  customerId!: string;

  @Matches(/\S/)
  @MaxLength(160)
  contactPerson!: string;

  @Matches(/\S/)
  @MaxLength(100)
  productId!: string;

  @Matches(/\S/)
  @MaxLength(80)
  quantity!: string;

  @Matches(/\S/)
  @MaxLength(200)
  application!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  requestedOn!: string;

  @Matches(/\S/)
  @MaxLength(100)
  assigneeId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  batchNumber!: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dispatchedOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  trackingNumber!: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  feedback!: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  followUpOn!: string | null;

}

export class EditSampleDescriptionDto extends SampleDescriptionDto {
  @IsOptional() @IsString() @MaxLength(4000)
  feedback?: string | null;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true })
  followUpOn?: string | null;
}

export class SampleRequestDto extends SampleRequestDetailsDto {
  @IsOptional()
  @IsIn(sampleTrialStatuses)
  trialStatus?: SampleRequestInput["trialStatus"];

  @IsOptional()
  @IsIn(sampleConversionStatuses)
  conversionStatus?: SampleRequestInput["conversionStatus"];
}

export class CreateSampleRequestDto extends SampleRequestDetailsDto {
  @IsIn(sampleTrialStatuses)
  trialStatus!: SampleRequestInput["trialStatus"];

  @IsIn(sampleConversionStatuses)
  conversionStatus!: SampleRequestInput["conversionStatus"];

  @IsUUID()
  requestId!: string;
}

export class CreateSampleGroupDto {
  @IsOptional() @IsString() @Matches(/\S/) @MaxLength(128)
  companyId?: string;

  @IsArray() @ArrayMinSize(1) @IsObject({ each: true })
  @ValidateNested({ each: true }) @Type(() => CreateSampleRequestDto)
  items!: CreateSampleRequestDto[];
}

export class SampleProgressDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  courierPartner?: string;

  @IsOptional()
  @IsIn(["Awaiting approval", "Packed", "Dispatched", "Delivered", "Testing in progress", "Trial complete"])
  trialStatus?: SampleRequestInput["trialStatus"];

  @IsOptional()
  @IsIn(sampleConversionStatuses)
  conversionStatus?: SampleRequestInput["conversionStatus"];
}
