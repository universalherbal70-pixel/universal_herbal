import type {
  ExportFormat,
  ExportResource,
  ImportResource,
  JobStatus,
} from "@herbal/types";

export const IMPORT_RESOURCES: ImportResource[] = [
  "customers",
  "leads",
  "products",
];

export const EXPORT_RESOURCES: ExportResource[] = [
  "customers",
  "leads",
  "products",
  "orders",
  "payments",
  "inventory",
  "notifications",
];

export const EXPORT_FORMATS: ExportFormat[] = ["csv", "json"];

export const JOB_STATUSES: JobStatus[] = [
  "queued",
  "active",
  "completed",
  "failed",
];

export const isImportResource = (value: string): value is ImportResource =>
  IMPORT_RESOURCES.includes(value as ImportResource);

export const isExportResource = (value: string): value is ExportResource =>
  EXPORT_RESOURCES.includes(value as ExportResource);

export const isExportFormat = (value: string): value is ExportFormat =>
  EXPORT_FORMATS.includes(value as ExportFormat);

export const isJobStatus = (value: string): value is JobStatus =>
  JOB_STATUSES.includes(value as JobStatus);
