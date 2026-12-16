import type { ManagedRole } from "@herbal/types";
import { managedRoles } from "../managed-roles";
import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class ApproveUserDto {
  @IsIn(managedRoles.filter(role => role !== "sales_finance"))
  role!: ManagedRole;
}

export class RenameUserDto {
  @IsString()
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

export class CreateUserDto extends RenameUserDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsIn(managedRoles)
  role?: ManagedRole;

  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  territory?: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  territory?: string;

  @IsOptional()
  @IsString()
  avatarColor?: string;
}
