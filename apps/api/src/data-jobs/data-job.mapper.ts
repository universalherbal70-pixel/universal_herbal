import type {
  ExportJobRecord,
  ImportJobRecord,
} from "@herbal/types";
import type { ExportJob, ImportJob } from "@prisma/client";
import {
  isExportFormat,
  isExportResource,
  isImportResource,
  isJobStatus,
} from "./data-jobs.constants";

export function mapImportJob(row: ImportJob): ImportJobRecord {
  const errors = Array.isArray(row.errors)
    ? (row.errors as Array<{ row: number; message: string }>)
    : [];
  return {
    id: row.id,
    userId: row.userId,
    resource: isImportResource(row.resource) ? row.resource : "customers",
    fileName: row.fileName,
    status: isJobStatus(row.status) ? row.status : "queued",
    total: row.total,
    processed: row.processed,
    created: row.created,
    updated: row.updated,
    failed: row.failed,
    errors,
    ...(row.error ? { error: row.error } : {}),
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

export function mapExportJob(row: ExportJob): ExportJobRecord {
  return {
    id: row.id,
    userId: row.userId,
    resource: isExportResource(row.resource) ? row.resource : "customers",
    format: isExportFormat(row.format) ? row.format : "csv",
    status: isJobStatus(row.status) ? row.status : "queued",
    fileName: row.fileName,
    total: row.total,
    ...(row.error ? { error: row.error } : {}),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
