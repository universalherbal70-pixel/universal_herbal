import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsISO8601, IsOptional, IsString, Matches, MaxLength, Length } from "class-validator";
import type { BulkMailDraft } from "@herbal/types";

export class BulkMailDto implements BulkMailDraft {
  @IsString() @Matches(/\S/) @MaxLength(180)
  subject!: string;

  @IsOptional() @IsString() @MaxLength(180)
  subjectB?: string;

  @IsString() @MaxLength(12000)
  body!: string;

  @IsBoolean()
  personalize!: boolean;

  @IsOptional() @IsBoolean()
  trackEngagement?: boolean;

  @IsOptional() @IsString() @Length(1, 100)
  signatureId?: string | null;

  @IsArray() @ArrayMaxSize(96) @ArrayUnique()
  @Matches(/^(customer|lead):[a-zA-Z0-9_-]{1,100}$/, { each: true })
  recipientKeys!: string[];

  @IsOptional() @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  scheduledAt?: string;
}
