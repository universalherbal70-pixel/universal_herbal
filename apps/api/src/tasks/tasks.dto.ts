import { IsIn, IsISO8601, IsOptional, IsString, Length, Matches, MaxLength, ValidateIf } from "class-validator";
import type { SaveTaskInput, TaskPriority, TaskRecordKind, TaskStatus } from "@herbal/types";

const kinds = ["lead", "deal", "contact", "company"];
const statuses = ["todo", "in-progress", "done"];

export class TaskQuery {
  @ValidateIf((query: TaskQuery) => query.recordId !== undefined || query.recordKind !== undefined)
  @IsIn(kinds)
  recordKind?: TaskRecordKind;

  @ValidateIf((query: TaskQuery) => query.recordId !== undefined || query.recordKind !== undefined)
  @IsString()
  @Length(1, 100)
  recordId?: string;
}

export class SaveTaskDto implements SaveTaskInput {
  @IsString()
  @MaxLength(180)
  @Matches(/\S/)
  title!: string;

  @IsString()
  @MaxLength(4000)
  description!: string;

  @IsString()
  @Length(1, 100)
  assigneeId!: string;

  @IsIn(["low", "medium", "high"])
  priority!: TaskPriority;

  @IsIn(statuses)
  status!: TaskStatus;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueDate!: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  @IsISO8601({ strict: true })
  dueAt!: string | null;

  @IsOptional()
  @IsIn(kinds)
  recordKind!: TaskRecordKind | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  recordId!: string | null;
}

export class TaskStatusDto {
  @IsIn(statuses)
  status!: TaskStatus;
}
