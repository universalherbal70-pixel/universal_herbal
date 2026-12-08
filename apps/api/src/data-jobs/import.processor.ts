import { isURL } from "class-validator";
import { chemicalProductCategories, chemicalProductForms, isChemicalCategory, legacyProductCategories, legacyProductForms, type ProductCategory, type ProductForm } from "@herbal/types";
import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import type { Prisma } from "@prisma/client";
import { customerTypeLabels, customerTypes } from "@herbal/types";
import type { ImportJobData } from "../queue/queue.types";
import { DataJobsService } from "./data-jobs.service";
import { normalizeEnumValue, parseImportContent, type CsvRow } from "./csv.util";
import { PrismaService } from "../prisma/prisma.service";

type RowOutcome = "created" | "updated";

const CUSTOMER_STATUSES = ["active", "vip", "at-risk", "new", "inactive"];
const LEAD_STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];
const LEAD_SOURCES = ["unknown", "website", "referral", "instagram", "expo", "whatsapp", "cold-call", "marketplace"];
const PRODUCT_CATEGORIES = [...chemicalProductCategories.map(({ id }) => id), ...legacyProductCategories];
const PRODUCT_FORMS = [...chemicalProductForms, ...legacyProductForms];

const pick = (row: CsvRow, ...keys: string[]) => {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && String(value).trim()) return String(value).trim();
  }
  return "";
};

const required = (row: CsvRow, label: string, ...keys: string[]) => {
  const value = pick(row, ...keys);
  if (!value) throw new Error(`${label} is required`);
  return value;
};

const number = (value: string, fallback = 0) => {
  if (!value) return fallback;
  const parsed = Number(value.replace(/[₹,\s%]/g, ""));
  if (!Number.isFinite(parsed)) throw new Error(`"${value}" is not a number`);
  return Math.round(parsed);
};

const date = (value: string, label: string) => {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${label} is required`);

  let parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const dayMonthYear = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(trimmed);
    if (dayMonthYear) {
      parsed = new Date(
        Number(dayMonthYear[3]),
        Number(dayMonthYear[2]) - 1,
        Number(dayMonthYear[1]),
      );
    } else if (/^\d{5,6}$/.test(trimmed)) {
      parsed = new Date(Date.UTC(1899, 11, 30) + Number(trimmed) * 86_400_000);
    }
  }
  if (Number.isNaN(parsed.getTime())) throw new Error(`${label} must be a valid date`);
  return parsed;
};

const list = (value: string) =>
  value
    .split(/[|;]/)
    .map((item) => item.trim())
    .filter(Boolean);

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

@Injectable()
export class ImportProcessor {
  private readonly logger = new Logger(ImportProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: DataJobsService,
  ) {}

  async process(job: Job<ImportJobData>) {
    const { jobId, userId, resource, content, fileName, encoding } = job.data;
    await this.prisma.importJob.update({
      where: { id: jobId },
      data: { status: "active", startedAt: new Date(), error: null },
    });

    let rows: CsvRow[];
    try {
      const buffer = encoding === "base64" ? Buffer.from(content, "base64") : Buffer.from(content, "utf8");
      rows = parseImportContent(buffer, fileName);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The file could not be parsed.";
      await this.finish(jobId, 0, 0, 0, 0, [{ row: 0, message }], message);
      throw error;
    }

    const actor = resource === "products" ? await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } }) : null;
    const createOnly = resource === "products" && (job.data.createOnly || actor?.role !== "admin");
    const errors: Array<{ row: number; message: string }> = [];
    let created = 0;
    let updated = 0;

    for (let index = 0; index < rows.length; index += 1) {
      try {
        const outcome = await this.applyRow(resource, rows[index], userId, createOnly);
        if (outcome === "created") created += 1;
        else updated += 1;
      } catch (error) {
        errors.push({
          row: index + 1,
          message: error instanceof Error ? error.message : String(error),
        });
      }

      const processed = index + 1;
      const progress = { processed, created, updated, failed: errors.length };
      await job.updateProgress(progress);
      if (processed % 10 === 0 || processed === rows.length) {
        await this.prisma.importJob.update({
          where: { id: jobId },
          data: {
            processed,
            created,
            updated,
            failed: errors.length,
            errors,
          },
        });
      }
    }

    const succeeded = created + updated;
    const failedMessage = succeeded === 0 && rows.length > 0 ? "No rows could be imported." : null;
    await this.finish(jobId, rows.length, created, updated, errors.length, errors, failedMessage);

    if (succeeded > 0) {
      await this.jobs.jobNotification(userId, {
        title: "Import complete",
        body: `${succeeded} ${resource} record${succeeded === 1 ? "" : "s"} imported from ${fileName}${errors.length ? ` · ${errors.length} row${errors.length === 1 ? "" : "s"} skipped` : ""}.`,
        href: "/settings?tab=data",
      });
    }

    this.logger.log(`Import ${jobId}: ${created} created, ${updated} updated, ${errors.length} failed`);
    return { created, updated, failed: errors.length, total: rows.length };
  }

  private async finish(
    jobId: string,
    processed: number,
    created: number,
    updated: number,
    failed: number,
    errors: Array<{ row: number; message: string }>,
    error: string | null,
  ) {
    await this.prisma.importJob.update({
      where: { id: jobId },
      data: {
        status: error ? "failed" : "completed",
        processed,
        created,
        updated,
        failed,
        errors,
        error,
        completedAt: new Date(),
      },
    });
  }

  private async applyRow(
    resource: ImportJobData["resource"],
    row: CsvRow,
    userId: string,
    createOnly: boolean,
  ): Promise<RowOutcome> {
    if (resource === "customers") return this.customer(row, userId);
    if (resource === "leads") return this.lead(row, userId);
    return this.product(row, createOnly);
  }

  private async customer(row: CsvRow, userId: string): Promise<RowOutcome> {
    const email = required(row, "Email", "email").toLowerCase();
    const name = required(row, "Name", "name");
    const requestedType = normalizeEnumValue(pick(row, "type"), "retail");
    const type = customerTypes.find((id) => id === requestedType || normalizeEnumValue(customerTypeLabels[id], "") === requestedType);
    if (!type) throw new Error(`Unknown customer type "${requestedType}"`);
    const status = normalizeEnumValue(pick(row, "status"), "new");
    if (!CUSTOMER_STATUSES.includes(status)) throw new Error(`Unknown customer status "${status}"`);

    const data = {
      name,
      company: pick(row, "company") || null,
      email,
      phone: required(row, "Phone", "phone"),
      type,
      status,
      city: required(row, "City", "city"),
      state: required(row, "State", "state"),
      line1: pick(row, "line1"),
      postalCode: pick(row, "postal_code", "postalcode"),
      country: pick(row, "country") || "India",
      tags: list(pick(row, "tags")),
      notes: pick(row, "notes") || null,
      initials: initialsOf(name),
    };

    const existing = await this.prisma.customer.findUnique({ where: { email } });
    if (existing) {
      await this.prisma.customer.update({ where: { id: existing.id }, data });
      return "updated";
    }
    await this.prisma.customer.create({
      data: { ...data, ownerId: userId, accent: "#3F7D5B" },
    });
    return "created";
  }

  private async lead(row: CsvRow, userId: string): Promise<RowOutcome> {
    const name = required(row, "Name", "name");
    const email = required(row, "Email", "email").toLowerCase();
    const stage = normalizeEnumValue(pick(row, "stage"), "new");
    if (!LEAD_STAGES.includes(stage)) throw new Error(`Unknown lead stage "${stage}"`);
    const source = normalizeEnumValue(pick(row, "source"), "website");
    if (!LEAD_SOURCES.includes(source)) throw new Error(`Unknown lead source "${source}"`);

    const data = {
      name,
      company: pick(row, "company") || null,
      email,
      phone: required(row, "Phone", "phone"),
      stage,
      source,
      value: number(pick(row, "value")),
      probability: number(pick(row, "probability"), 20),
      city: required(row, "City", "city"),
      expectedCloseAt: date(
        required(row, "Expected close", "expected_close_at"),
        "Expected close",
      ),
      tags: list(pick(row, "tags")),
      notes: pick(row, "notes") || null,
      initials: initialsOf(name),
    };

    const existing = await this.prisma.lead.findFirst({
      where: { email, name, ownerId: userId },
    });
    if (existing) {
      await this.prisma.lead.update({ where: { id: existing.id }, data });
      return "updated";
    }
    await this.prisma.lead.create({
      data: { ...data, ownerId: userId, accent: "#3F7D5B" },
    });
    return "created";
  }

  private async product(row: CsvRow, createOnly: boolean): Promise<RowOutcome> {
    const sku = required(row, "SKU", "sku").toUpperCase();
    const name = required(row, "Name", "name");
    const category = normalizeEnumValue(pick(row, "category"));
    if (!PRODUCT_CATEGORIES.includes(category as ProductCategory)) {
      throw new Error(`Unknown product category "${category}"`);
    }
    const form = normalizeEnumValue(pick(row, "form"));
    if (!PRODUCT_FORMS.includes(form as ProductForm)) throw new Error(`Unknown product form "${form}"`);

    const chemical = isChemicalCategory(category);
    const chemicalName = chemical ? required(row, "Chemical name", "chemical_name") : undefined;
    const casNumber = pick(row, "cas_number") || undefined;
    const sdsUrl = pick(row, "sds_url") || undefined;
    if (chemical && !(chemicalProductForms as readonly string[]).includes(form)) throw new Error("Choose a chemical sample form.");
    if (casNumber && !/^\d{2,7}-\d{2}-\d$/.test(casNumber)) throw new Error("Enter a valid CAS number.");
    if (sdsUrl && !isURL(sdsUrl, { require_protocol: true, protocols: ["http", "https"], disallow_auth: true })) {
      throw new Error("Enter a valid HTTP or HTTPS SDS URL.");
    }
    const accent = chemicalProductCategories.find(({ id }) => id === category);

    const data = {
      sku,
      name,
      botanicalName: chemical ? undefined : required(row, "Legacy identification", "botanical_name"),
      chemicalName,
      casNumber,
      grade: pick(row, "grade") || undefined,
      lotNumber: pick(row, "lot_number") || undefined,
      sdsUrl,
      category,
      form,
      price: number(required(row, "Price", "price")),
      cost: number(pick(row, "cost")),
      stock: number(pick(row, "stock")),
      reorderLevel: number(pick(row, "reorder_level", "reorderlevel")),
      warehouse: pick(row, "warehouse") || "Pune — Main",
      status: pick(row, "status") || "active",
      description: pick(row, "description") || name,
      benefits: list(pick(row, "benefits")),
      accent: accent ? [accent.accent, accent.tint] : ["#28586e", "#acd6e2"],
      unit: pick(row, "unit") || "pack",
    };

    const existing = createOnly
      ? await this.prisma.product.findFirst({ where: { sku: { equals: sku, mode: "insensitive" } } })
      : await this.prisma.product.findUnique({ where: { sku } });
    if (existing) {
      if (createOnly) throw new Error("A sample with this SKU already exists.");
      await this.prisma.product.update({ where: { id: existing.id }, data });
      return "updated";
    }
    await this.prisma.product.create({ data: { ...data, botanicalName: data.botanicalName ?? "" } });
    return "created";
  }
}
