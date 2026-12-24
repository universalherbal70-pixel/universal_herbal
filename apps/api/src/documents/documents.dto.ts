import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from "class-validator";
import type { DocumentCategory, DocumentRecordKind } from "@herbal/types";

const categories = ["proposal", "contract", "marketing", "billing", "onboarding"];
const recordKinds = ["lead", "deal", "company", "contact"];

export class DocumentQuery {
  @IsOptional() @IsString() @Length(0, 180)
  search?: string;

  @IsOptional() @IsIn(categories)
  category?: DocumentCategory;

  @IsOptional() @IsIn(recordKinds)
  recordKind?: DocumentRecordKind;

  @IsOptional() @IsString() @Length(1, 100)
  recordId?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  uploadedOn?: string;

  @IsOptional() @IsIn(["true", "false"])
  template?: string;

  @IsOptional() @IsInt() @Min(1) @Max(1000000)
  page?: number;
}

export class UpdateDocumentDto {
  @IsOptional() @IsString() @Length(1, 180)
  name?: string;

  @IsOptional() @IsIn(categories)
  category?: DocumentCategory;

  @IsOptional() @IsIn([...recordKinds, "none"])
  recordKind?: DocumentRecordKind | "none";

  @IsOptional() @IsString() @Length(1, 100)
  recordId?: string;
}

export class UploadDocumentDto extends UpdateDocumentDto {
  @IsIn(categories)
  declare category: DocumentCategory;

  @IsOptional() @IsIn(["true", "false"])
  template?: string;
}
