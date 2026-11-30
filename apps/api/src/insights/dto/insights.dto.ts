import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsOptional, IsString } from "class-validator";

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
