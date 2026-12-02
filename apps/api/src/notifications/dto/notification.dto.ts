import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export class CreateCustomerReminderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customerId!: string;

  @IsString()
  @MaxLength(500)
  message!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  remindAt?: string;
}

export class CreateNotificationDto {
  @IsString()
  @MaxLength(80)
  title!: string;

  @IsString()
  @MaxLength(500)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  href?: string;

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inApp?: boolean;

  @IsOptional()
  @IsBoolean()
  email?: boolean;
}
