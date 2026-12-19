import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ExportJobData } from "../queue/queue.types";
import { PrismaService } from "../prisma/prisma.service";
import { DataJobsService } from "./data-jobs.service";
import { toCsv } from "./csv.util";
import { exportFilePath } from "./storage.util";

type ExportRow = Record<string, unknown>;

@Injectable()
export class ExportProcessor {
  private readonly logger = new Logger(ExportProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: DataJobsService,
  ) {}

  async process(job: Job<ExportJobData>) {
    const { jobId, userId, resource, format } = job.data;
    await this.prisma.exportJob.update({
      where: { id: jobId },
      data: { status: "active", error: null },
    });

    try {
      const rows = await this.collect(userId, resource);
      const content =
        format === "json" ? JSON.stringify(rows, null, 2) : toCsv(rows);
      const filePath = exportFilePath(jobId, format);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, "utf8");

      await this.prisma.exportJob.update({
        where: { id: jobId },
        data: {
          status: "completed",
          filePath,
          total: rows.length,
          completedAt: new Date(),
        },
      });

      await this.jobs.jobNotification(userId, {
        title: "Export ready",
        body: `${rows.length} ${resource} record${rows.length === 1 ? "" : "s"} are ready to download.`,
        href: "/settings?tab=data",
      });

      this.logger.log(`Export ${jobId}: ${rows.length} rows written`);
      return { total: rows.length, format };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.exportJob.update({
        where: { id: jobId },
        data: { status: "failed", error: message, completedAt: new Date() },
      });
      throw error;
    }
  }

  private async collect(userId: string, resource: ExportJobData["resource"]): Promise<ExportRow[]> {
    if (resource === "customers") {
      const rows = await this.prisma.customer.findMany({ where: { status: { not: "archived" } }, orderBy: { createdAt: "desc" } });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        company: row.company ?? "",
        email: row.email,
        phone: row.phone,
        type: row.type,
        status: row.status,
        city: row.city,
        state: row.state,
        postalCode: row.postalCode,
        lifetimeValue: row.lifetimeValue,
        ordersCount: row.ordersCount,
        tags: row.tags.join("|"),
        createdAt: row.createdAt.toISOString(),
      }));
    }

    if (resource === "leads") {
      const rows = await this.prisma.lead.findMany({ orderBy: { createdAt: "desc" } });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        company: row.company ?? "",
        email: row.email,
        phone: row.phone,
        stage: row.stage,
        source: row.source,
        value: row.value,
        probability: row.probability,
        city: row.city,
        expectedCloseAt: row.expectedCloseAt.toISOString(),
        tags: row.tags.join("|"),
        createdAt: row.createdAt.toISOString(),
      }));
    }

    if (resource === "products") {
      const rows = await this.prisma.product.findMany({ orderBy: { name: "asc" } });
      return rows.map((row) => ({
        id: row.id,
        sku: row.sku,
        name: row.name,
        chemicalName: row.chemicalName ?? "",
        casNumber: row.casNumber ?? "",
        grade: row.grade ?? "",
        lotNumber: row.lotNumber ?? "",
        sdsUrl: row.sdsUrl ?? "",
        botanicalName: row.botanicalName,
        category: row.category,
        form: row.form,
        price: row.price,
        cost: row.cost,
        stock: row.stock,
        reorderLevel: row.reorderLevel,
        warehouse: row.warehouse,
        status: row.status,
        unit: row.unit,
        soldThisMonth: row.soldThisMonth,
        rating: row.rating,
        benefits: row.benefits.join("|"),
      }));
    }

    if (resource === "orders") {
      const rows = await this.prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: { customer: true },
      });
      return rows.map((row) => ({
        id: row.id,
        number: row.number,
        customer: row.customer.name,
        customerEmail: row.customer.email,
        status: row.status,
        paymentStatus: row.paymentStatus,
        paymentMethod: row.paymentMethod,
        subtotal: row.subtotal,
        tax: row.tax,
        shipping: row.shipping,
        discount: row.discount,
        total: row.total,
        city: row.city,
        channel: row.channel,
        expectedAt: row.expectedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      }));
    }

    if (resource === "payments") {
      const rows = await this.prisma.payment.findMany({
        orderBy: { dueAt: "desc" },
        include: { order: { include: { customer: true } } },
      });
      return rows.map((row) => ({
        id: row.id,
        orderNumber: row.order.number,
        customer: row.order.customer.name,
        amount: row.amount,
        method: row.method,
        status: row.status,
        reference: row.reference,
        dueAt: row.dueAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? "",
      }));
    }

    if (resource === "inventory") {
      const rows = await this.prisma.inventoryMovement.findMany({
        orderBy: { createdAt: "desc" },
        include: { product: true },
      });
      return rows.map((row) => ({
        id: row.id,
        sku: row.product.sku,
        product: row.product.name,
        type: row.type,
        quantity: row.quantity,
        reference: row.reference,
        warehouse: row.warehouse,
        createdBy: row.createdBy,
        createdAt: row.createdAt.toISOString(),
      }));
    }

    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      href: row.href ?? "",
      readAt: row.readAt?.toISOString() ?? "",
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
