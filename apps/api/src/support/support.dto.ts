import { IsIn, IsInt, IsOptional, Matches, Max, MaxLength, Min } from "class-validator";
import { supportChannels, supportPriorities, supportStatuses, type SupportCaseInput } from "@herbal/types";

export class SupportMessageDto {
  @Matches(/\S/)
  @MaxLength(10000)
  body!: string;
}

export class CreateSupportCaseDto extends SupportMessageDto implements SupportCaseInput {
  @IsOptional()
  @IsIn(supportStatuses)
  status?: (typeof supportStatuses)[number];

  @IsOptional()
  @Matches(/\S/)
  @MaxLength(100)
  assigneeId?: string;

  @Matches(/\S/)
  @MaxLength(200)
  subject!: string;

  @Matches(/\S/)
  @MaxLength(100)
  orderId!: string;

  @IsIn(supportChannels)
  channel!: SupportCaseInput["channel"];

  @Matches(/\S/)
  @MaxLength(100)
  category!: string;

  @IsIn(supportPriorities)
  priority!: SupportCaseInput["priority"];
}

export class UpdateSupportCaseDto {
  @IsOptional()
  @IsIn(supportStatuses)
  status?: (typeof supportStatuses)[number];

  @IsOptional()
  @Matches(/\S/)
  @MaxLength(100)
  assigneeId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  satisfaction?: number | null;
}

export class SupportSolutionDto extends SupportMessageDto {
  @Matches(/\S/)
  @MaxLength(200)
  title!: string;

  @Matches(/\S/)
  @MaxLength(100)
  category!: string;
}
