import { IsBoolean, IsOptional, IsString, IsUrl, Matches, MaxLength } from "class-validator";
import type { SaveMailSignatureInput } from "@herbal/types";

export class SaveMailSignatureDto implements SaveMailSignatureInput {
  @IsString() @Matches(/\S/) @MaxLength(80)
  name!: string;

  @IsString() @Matches(/\S/) @MaxLength(2000)
  body!: string;

  @IsOptional() @IsString() @MaxLength(100)
  linkLabel?: string;

  @IsOptional() @MaxLength(1000)
  @IsUrl({ require_protocol: true, protocols: ["https", "http"], disallow_auth: true })
  linkUrl?: string;

  @IsBoolean()
  isDefault!: boolean;
}
