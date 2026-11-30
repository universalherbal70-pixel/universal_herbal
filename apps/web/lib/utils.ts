import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDate, formatDateTime, timeAgo } from "@herbal/shared";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function validDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatOptionalDate(
  value?: string | Date | null,
  style: "short" | "long" = "short",
): string {
  const date = validDate(value);
  return date ? formatDate(date, style) : "—";
}

export function formatOptionalDateTime(value?: string | Date | null): string {
  const date = validDate(value);
  return date ? formatDateTime(date) : "—";
}

export function formatOptionalMonth(value?: string | Date | null): string {
  const date = validDate(value);
  if (!date) return "Overview";
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(date);
}

/** Formats a relative time against API-provided `now`, without falling back to a render-time clock. */
export function timeAgoWithReference(
  value?: string | Date | null,
  reference?: string | Date | null,
): string {
  const date = validDate(value);
  if (!date) return "—";
  const now = validDate(reference);
  return now ? timeAgo(date, now) : formatDate(date);
}

export type CsvValue = string | number | boolean | null | undefined;

const escapeCsv = (value: CsvValue) => {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function downloadCsv(filename: string, header: CsvValue[], rows: CsvValue[][]) {
  const csv = [header, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
