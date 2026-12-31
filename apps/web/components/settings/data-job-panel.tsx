"use client";

import { hasAdminAccess } from "@herbal/types";
import { ApiOptions } from "@/components/ui/api-options";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import type {
  ExportFormat,
  ExportJobRecord,
  ExportResource,
  ImportJobRecord,
  ImportResource,
  JobStatus,
} from "@herbal/types";
import {
  createExport,
  createImport,
  downloadExport,
  listExports,
  listImports,
  removeExportJob,
  removeImportJob,
} from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

const IMPORT_RESOURCES: ImportResource[] = ["customers", "leads", "products"];
const EXPORT_RESOURCES: ExportResource[] = [
  "customers",
  "leads",
  "products",
  "orders",
  "payments",
  "inventory",
  "notifications",
];

const ACTIVE_STATUSES: JobStatus[] = ["queued", "active"];
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

const IMPORT_COLUMNS: Record<ImportResource, string> = {
  customers: "name, email, phone, city, state, type, status, company, line1, tags",
  leads: "name, email, phone, city, expectedCloseAt, stage, source, value, probability, tags",
  products: "sku, name, chemicalName, casNumber, grade, lotNumber, sdsUrl, category, form, unit, price, cost, stock, reorderLevel, warehouse",
};

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: "queued",
  active: "working",
  completed: "completed",
  failed: "failed",
};

function jobKey(kind: "import" | "export", id: string) {
  return `${kind}:${id}`;
}

function statusChip(status: JobStatus) {
  const styles: Record<JobStatus, string> = {
    queued: "bg-paper text-muted ring-line",
    active: "bg-amber-500/10 text-amber-700 ring-amber-500/20",
    completed: "bg-mint/60 text-forest ring-emerald/20",
    failed: "bg-clay/10 text-clay ring-clay/20",
  };
  return <span className={`chip ${styles[status]}`}>{STATUS_LABELS[status]}</span>;
}

function validateFile(file: File) {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension !== "csv" && extension !== "xlsx" && extension !== "xls") {
    return "Only .csv, .xlsx and .xls files can be imported.";
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return "Import files must be 10 MB or smaller.";
  }
  return null;
}

export function DataJobPanel({ initialImportResource }: { initialImportResource?: ImportResource }) {
  const { user } = useCrm();
  const fileInput = useRef<HTMLInputElement>(null);
  const isAdmin = hasAdminAccess(user?.role);
  const importResources = IMPORT_RESOURCES.filter((item) => isAdmin || item === "leads");
  const [requestedImportResource, setImportResource] = useState<ImportResource>(initialImportResource ?? "customers");
  const importResource = importResources.includes(requestedImportResource) ? requestedImportResource : importResources[0];
  const [exportResource, setExportResource] = useState<ExportResource>("customers");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("csv");
  const [file, setFile] = useState<File | null>(null);
  const [imports, setImports] = useState<ImportJobRecord[]>([]);
  const [exports, setExports] = useState<ExportJobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { toast } = useToast();
  const previousStatuses = useRef(new Map<string, JobStatus>());
  const hasLoaded = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const [importJobs, exportJobs] = await Promise.all([
        listImports({ pageSize: 20 }),
        listExports({ pageSize: 20 }),
      ]);

      const nextStatuses = new Map<string, JobStatus>();
      for (const job of importJobs.data) nextStatuses.set(jobKey("import", job.id), job.status);
      for (const job of exportJobs.data) nextStatuses.set(jobKey("export", job.id), job.status);

      if (hasLoaded.current) {
        for (const job of importJobs.data) {
          const previous = previousStatuses.current.get(jobKey("import", job.id));
          if (!previous || previous === job.status) continue;
          if (job.status === "active") {
            toast({
              title: "Now it's working",
              description: `${job.fileName} is being processed by the worker.`,
              tone: "info",
            });
          } else if (job.status === "completed") {
            toast({
              title: "Upload successful",
              description: `${job.fileName} · ${job.created} created, ${job.updated} updated.`,
            });
          } else if (job.status === "failed") {
            toast({
              title: "Import failed",
              description: job.error ?? `${job.fileName} could not be completed.`,
              tone: "error",
            });
          }
        }
        for (const job of exportJobs.data) {
          const previous = previousStatuses.current.get(jobKey("export", job.id));
          if (!previous || previous === job.status) continue;
          if (job.status === "active") {
            toast({
              title: "Now it's working",
              description: `${job.fileName} is being processed by the worker.`,
              tone: "info",
            });
          } else if (job.status === "completed") {
            toast({ title: "Export ready", description: `${job.fileName} is ready to download.` });
          } else if (job.status === "failed") {
            toast({
              title: "Export failed",
              description: job.error ?? `${job.fileName} could not be completed.`,
              tone: "error",
            });
          }
        }
      }

      previousStatuses.current = nextStatuses;
      hasLoaded.current = true;
      setImports(importJobs.data);
      setExports(exportJobs.data);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load import/export jobs.");
    } finally {
      setLoading(false);
    }
  }, [toast, setError]);

  useEffect(() => {
    // Load the initial job history from the API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const hasActiveJobs = [...imports, ...exports].some((job) =>
    ACTIVE_STATUSES.includes(job.status),
  );
  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, refresh]);

  const submitImport = async () => {
    if (!file) {
      setError("Choose a CSV or Excel file before starting an import.");
      return;
    }
    const problem = validateFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy("import");
    setError(null);
    setNotice(null);
    try {
      const job = await createImport(importResource, file);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setNotice(`Import queued as ${job.fileName}. The worker will process it shortly.`);
      toast({
        title: "Import queued",
        description: `${job.fileName} is in the background queue.`,
        tone: "info",
      });
      await refresh();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not queue the import.";
      setError(message);
      toast({ title: "Could not queue import", description: message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const submitExport = async () => {
    setBusy("export");
    setError(null);
    setNotice(null);
    try {
      const job = await createExport(exportResource, exportFormat);
      setNotice(`${job.fileName} is queued. Download it here when the worker finishes.`);
      toast({
        title: "Export queued",
        description: `${job.fileName} is in the background queue.`,
        tone: "info",
      });
      await refresh();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not queue the export.";
      setError(message);
      toast({ title: "Could not queue export", description: message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const download = async (job: ExportJobRecord) => {
    setBusy(job.id);
    setError(null);
    try {
      const name = await downloadExport(job.id, job.fileName);
      setNotice(`${name} downloaded.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not download the export.");
    } finally {
      setBusy(null);
    }
  };

  const removeJob = async (kind: "import" | "export", id: string) => {
    setBusy(id);
    setError(null);
    try {
      if (kind === "import") await removeImportJob(id);
      else await removeExportJob(id);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the job.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line/70 p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
            <UploadCloud className="size-3.5 text-forest" /> Import records
          </p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Upload CSV or Excel (.xlsx/.xls). {importResource === "products" && !isAdmin
              ? "Only new sample SKUs are imported."
              : "Existing records are matched by email (customers/leads) or SKU (products)."}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select
              value={importResource}
              onChange={(event) => setImportResource(event.target.value as ImportResource)}
              className="select"
              aria-label="Import resource"
            >
              {importResources.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                if (!selected) {
                  setFile(null);
                  return;
                }
                const problem = validateFile(selected);
                if (problem) {
                  setFile(null);
                  setError(problem);
                  setNotice(null);
                  event.target.value = "";
                  return;
                }
                setFile(selected);
                setError(null);
                setNotice(null);
              }}
              className="input text-[11px]"
              aria-label="Import file"
            />
          </div>
          <p className="mt-1.5 truncate text-[10px] text-muted">
            {file ? `${file.name} · ${Math.ceil(file.size / 1024)} KB` : "No file selected (max 10 MB)."}
          </p>
          <p className="mt-1 text-[9.5px] leading-relaxed text-muted/80">
            Columns: {IMPORT_COLUMNS[importResource]}
          </p>
          <button
            type="button"
            onClick={() => void submitImport()}
            disabled={busy !== null || !file}
            className="btn-primary mt-3 text-[11px]"
          >
            {busy === "import" ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
            Queue import
          </button>
        </div>

        <div className="rounded-2xl border border-line/70 p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
            <Download className="size-3.5 text-forest" /> Export records
          </p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Generate a CSV or JSON snapshot in the background, then download it from job history.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select
              value={exportResource}
              onChange={(event) => setExportResource(event.target.value as ExportResource)}
              className="select"
              aria-label="Export resource"
            >
              {EXPORT_RESOURCES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select
              value={exportFormat}
              onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
              className="select"
              aria-label="Export format"
            >
              <ApiOptions group="exportFormat" />
            </select>
          </div>
          <button
            type="button"
            onClick={() => void submitExport()}
            disabled={busy !== null}
            className="btn-secondary mt-3 text-[11px]"
          >
            {busy === "export" ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            Queue export
          </button>
        </div>
      </div>

      {notice ? (
        <p className="rounded-xl bg-mint/40 px-3 py-2 text-[11px] font-medium text-forest">{notice}</p>
      ) : null}
      {error ? (
        <p className="flex items-center gap-1.5 rounded-xl bg-clay/10 px-3 py-2 text-[11px] text-clay">
          <AlertCircle className="size-3.5" /> {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-ink">Job history</p>
        <button type="button" onClick={() => void refresh()} className="btn-ghost text-[10.5px]">
          <RefreshCw className={loading ? "size-3 animate-spin" : "size-3"} /> Refresh
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-line/70">
          <p className="border-b border-line/60 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Imports
          </p>
          {imports.length === 0 ? (
            <p className="px-3 py-6 text-center text-[10.5px] text-muted">No imports yet.</p>
          ) : (
            <ul className="divide-y divide-line/50">
              {imports.map((job) => (
                <li key={job.id} className="flex items-start gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[11px] font-semibold text-ink">{job.fileName}</p>
                      {statusChip(job.status)}
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {job.resource} · {job.processed}/{job.total} rows · {job.created} created, {job.updated} updated, {job.failed} failed
                    </p>
                    {job.error ? <p className="mt-0.5 text-[10px] text-clay">{job.error}</p> : null}
                    {job.errors.length > 0 ? (
                      <details className="mt-1 text-[10px] text-clay">
                        <summary className="cursor-pointer font-semibold">
                          {job.errors.length} row{job.errors.length === 1 ? "" : "s"} skipped
                        </summary>
                        <ul className="mt-1 space-y-0.5 pl-3">
                          {job.errors.slice(0, 5).map((entry) => (
                            <li key={entry.row}>
                              Row {entry.row}: {entry.message}
                            </li>
                          ))}
                          {job.errors.length > 5 ? (
                            <li>and {job.errors.length - 5} more…</li>
                          ) : null}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeJob("import", job.id)}
                    disabled={busy === job.id}
                    className="icon-btn size-7 text-clay"
                    aria-label={`Remove import ${job.fileName}`}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line/70">
          <p className="border-b border-line/60 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Exports
          </p>
          {exports.length === 0 ? (
            <p className="px-3 py-6 text-center text-[10.5px] text-muted">No exports yet.</p>
          ) : (
            <ul className="divide-y divide-line/50">
              {exports.map((job) => (
                <li key={job.id} className="flex items-start gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[11px] font-semibold text-ink">{job.fileName}</p>
                      {statusChip(job.status)}
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {job.resource} · {job.format.toUpperCase()} · {job.total} rows
                    </p>
                    {job.error ? <p className="mt-0.5 text-[10px] text-clay">{job.error}</p> : null}
                  </div>
                  {job.status === "completed" ? (
                    <button
                      type="button"
                      onClick={() => void download(job)}
                      disabled={busy === job.id}
                      className="icon-btn size-7 text-forest"
                      aria-label={`Download ${job.fileName}`}
                    >
                      <Download className="size-3" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void removeJob("export", job.id)}
                    disabled={busy === job.id}
                    className="icon-btn size-7 text-clay"
                    aria-label={`Remove export ${job.fileName}`}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {hasActiveJobs ? (
        <p className="flex items-center gap-1.5 text-[10px] text-muted">
          <Loader2 className="size-3 animate-spin" /> Checking job status every few seconds…
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-[10px] text-muted">
          <CheckCircle2 className="size-3 text-forest" /> Redis + worker connected jobs are processed outside the web process.
        </p>
      )}
    </div>
  );
}
