import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUrl, Length, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import type { CallDirection, CallOutcome, TaskRecordKind, SalesActivityKind, SaveCallInput, SaveMeetingInput } from "@herbal/types";

export const salesActivityKinds = [
  "call-connected", "call-no-answer", "call-other", "email", "meeting", "task", "note",
] as const satisfies readonly SalesActivityKind[];

export class EditActivityDto {
  @IsIn(["note", "task", "email"])
  kind!: "note" | "task" | "email";

  @IsString() @Matches(/\S/) @MaxLength(180)
  title!: string;

  @IsString() @MaxLength(12000)
  detail!: string;
}

export class LogSalesActivityDto {
  @IsIn(salesActivityKinds)
  kind!: SalesActivityKind;

  @IsString()
  @Matches(/\S/, { message: "Enter an activity title." })
  @MaxLength(140)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  detail?: string;

  @ValidateIf((dto: LogSalesActivityDto) => dto.recordKind !== undefined || dto.recordId !== undefined)
  @IsIn(["deal", "company", "contact", "lead"])
  recordKind?: TaskRecordKind;

  @ValidateIf((dto: LogSalesActivityDto) => dto.recordKind !== undefined || dto.recordId !== undefined)
  @IsString()
  @Length(1, 100)
  recordId?: string;
}

/** Points are opaque to the API — the workspace UI owns their shape. */
export class UpdateMetricDto {
  @IsArray()
  // Without an element type, implicit conversion turns each plain point into
  // an empty array. `Object` keeps the opaque point shapes intact.
  @Type(() => Object)
  points!: unknown[];
}

export class UpdateWorkspaceSettingsDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  businessName?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsBoolean()
  lowStockAlerts?: boolean;

  @IsOptional()
  @IsBoolean()
  weeklyDigest?: boolean;

  @IsOptional()
  @IsBoolean()
  orderNotifications?: boolean;
}

export class MeetingCommentDto {
  @IsString() @Matches(/\S/) @MaxLength(1000)
  text!: string;
}

export class SaveMeetingDto implements SaveMeetingInput {
  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;

  @IsOptional() @IsString() @MaxLength(250)
  location?: string;

  @IsOptional() @IsIn(["scheduled", "completed", "rescheduled", "no-show", "cancelled"])
  outcome?: SaveMeetingInput["outcome"];

  @ValidateIf((dto: SaveMeetingDto) => dto.recordKind !== undefined || dto.recordId !== undefined)
  @IsIn(["deal", "company", "contact", "lead"])
  recordKind?: TaskRecordKind;

  @ValidateIf((dto: SaveMeetingDto) => dto.recordKind !== undefined || dto.recordId !== undefined)
  @IsString()
  @Length(1, 100)
  recordId?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(140)
  title!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  @IsISO8601({ strict: true })
  startsAt!: string;

  @IsInt()
  @Min(1)
  @Max(1440)
  durationMinutes!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  attendeeCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  platform?: string;

  @IsOptional()
  @MaxLength(2000)
  @IsUrl({ require_protocol: true, protocols: ["https", "http"], disallow_auth: true })
  joinUrl?: string;

  @IsOptional()
  @MaxLength(2000)
  @IsUrl({ require_protocol: true, protocols: ["https", "http"], disallow_auth: true })
  recordingUrl?: string;
}

export class SaveCallDto implements SaveCallInput {
  @IsOptional() @IsString() @Length(1, 100)
  companyId?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(140)
  contactName!: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  contactId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  @IsISO8601({ strict: true })
  when!: string;

  @IsIn(["inbound", "outbound"])
  direction!: CallDirection;

  @IsIn(["scheduled", "connected", "voicemail", "no-answer", "demo-booked", "other"])
  outcome!: CallOutcome;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(86400)
  durationSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @MaxLength(2000)
  @IsUrl({ require_protocol: true, protocols: ["https", "http"], disallow_auth: true })
  recordingUrl?: string;
}
