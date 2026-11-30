import { IsEmail, IsIn, IsOptional, IsString, MinLength } from "class-validator";
import type { UserRole } from "@herbal/types";

const ROLES: UserRole[] = ["owner", "admin", "manager", "sales", "fulfillment"];

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEmail()
  email!: string;

  @IsIn(ROLES)
  role!: UserRole;

  @IsString()
  @MinLength(6)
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
