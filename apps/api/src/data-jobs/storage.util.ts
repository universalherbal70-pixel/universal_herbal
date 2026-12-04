export const FILE_UPLOAD_LIMIT = 10 * 1024 * 1024;

import { join, resolve } from "node:path";

export function exportDirectory(): string {
  const configured = process.env.EXPORT_DIR?.trim();
  return resolve(configured || join(process.cwd(), "storage", "exports"));
}

export function exportFilePath(id: string, format: string): string {
  return join(exportDirectory(), `${id}.${format}`);
}
