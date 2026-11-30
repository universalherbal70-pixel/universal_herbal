import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import type { ExportFormat, ExportResource, ImportResource } from "@herbal/types";
import {
  EXPORT_FORMATS,
  EXPORT_RESOURCES,
  IMPORT_RESOURCES,
} from "../data-jobs.constants";

export class CreateImportDto {
  @IsIn(IMPORT_RESOURCES)
  resource!: ImportResource;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  fileName?: string;
}

export class CreateExportDto {
  @IsIn(EXPORT_RESOURCES)
  resource!: ExportResource;

  @IsIn(EXPORT_FORMATS)
  format!: ExportFormat;
}

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}
