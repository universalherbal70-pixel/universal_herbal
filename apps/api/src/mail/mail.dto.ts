import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsISO8601, IsOptional, IsString, Length, Matches, MaxLength } from "class-validator";
import type { MailChanges, SaveMailInput } from "@herbal/types";

export class SaveMailDto implements SaveMailInput {
  @IsOptional() @IsString() @Length(1, 100)
  companyId?: string;

  @IsOptional() @IsString() @Length(1, 100)
  quoteId?: string;

  @IsOptional() @Matches(/^(INR|USD|GBP|EUR):\d+$/) @MaxLength(30)
  quoteTotal?: string;

  @IsString() @Matches(/\S/) @MaxLength(180)
  subject!: string;

  @IsString() @MaxLength(12000)
  body!: string;

  @IsEmail() @MaxLength(254)
  address!: string;

  @IsOptional() @IsString() @MaxLength(140)
  senderName?: string;

  @IsIn(["send", "draft", "schedule", "log-sent", "log-received"])
  action!: SaveMailInput["action"];

  @IsOptional() @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  scheduledAt?: string;
}

export class UpdateMailDto implements MailChanges {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsString({ each: true }) @Length(1, 100, { each: true })
  ids!: string[];

  @IsOptional() @IsBoolean()
  read?: boolean;

  @IsOptional() @IsBoolean()
  starred?: boolean;

  @IsOptional() @IsBoolean()
  archived?: boolean;

  @IsOptional() @IsBoolean()
  trashed?: boolean;
}
