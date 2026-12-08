import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  ExportJobRecord,
  ImportJobRecord,
  Paginated,
} from "@herbal/types";
import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { QueueService } from "../queue/queue.service";
import { mapExportJob, mapImportJob } from "./data-job.mapper";
import { parseImportContent } from "./csv.util";
import type { CreateExportDto, CreateImportDto, UploadedFile } from "./dto/data-job.dto";
import { exportFilePath } from "./storage.util";

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

@Injectable()
export class DataJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
    private readonly notifications: NotificationsService,
  ) {}

  async createImport(
    userId: string,
    dto: CreateImportDto,
    file?: UploadedFile,
    createOnly = false,
  ): Promise<ImportJobRecord> {
    if (!file?.buffer) {
      throw new BadRequestException("Attach a CSV or Excel file to import.");
    }
    const extension = file.originalname.toLowerCase().split(".").pop();
    if (extension !== "csv" && extension !== "xlsx" && extension !== "xls") {
      throw new BadRequestException("Only .csv, .xlsx and .xls files are supported.");
    }
    if (file.buffer.byteLength > MAX_IMPORT_BYTES) {
      throw new BadRequestException("Import files must be 10 MB or smaller.");
    }

    const zipSignature = file.buffer[0] === 0x50 && file.buffer[1] === 0x4b;
    const oldExcelSignature = file.buffer[0] === 0xd0 && file.buffer[1] === 0xcf;
    const encoding = extension !== "csv" || zipSignature || oldExcelSignature ? "base64" : "utf8";
    const content = encoding === "base64" ? file.buffer.toString("base64") : file.buffer.toString("utf8");
    let total = 0;
    try {
      total = parseImportContent(file.buffer, file.originalname).length;
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "The file could not be parsed.",
      );
    }

    const row = await this.prisma.importJob.create({
      data: {
        userId,
        resource: dto.resource,
        fileName: dto.fileName || file.originalname,
        total,
      },
    });

    try {
      await this.queues.enqueueImport({
        jobId: row.id,
        userId,
        resource: dto.resource,
        fileName: row.fileName,
        content,
        encoding,
        createOnly,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.importJob.update({
        where: { id: row.id },
        data: { status: "failed", error: message, completedAt: new Date() },
      });
      throw error;
    }

    return mapImportJob({ ...row, status: "queued" });
  }

  async listImports(userId: string, query: PageQuery): Promise<Paginated<ImportJobRecord>> {
    const { page, pageSize, skip, take } = pageParams(query);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.importJob.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      this.prisma.importJob.count({ where: { userId } }),
    ]);
    return paginate(rows.map(mapImportJob), total, page, pageSize);
  }

  async getImport(userId: string, id: string): Promise<ImportJobRecord> {
    const row = await this.prisma.importJob.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException("Import job not found");
    return mapImportJob(row);
  }

  async removeImport(userId: string, id: string) {
    await this.getImport(userId, id);
    await this.prisma.importJob.delete({ where: { id } });
    return { id, deleted: true };
  }

  async createExport(userId: string, dto: CreateExportDto): Promise<ExportJobRecord> {
    const fileName = `${dto.resource}-${Date.now()}.${dto.format}`;
    const row = await this.prisma.exportJob.create({
      data: {
        userId,
        resource: dto.resource,
        format: dto.format,
        fileName,
      },
    });

    try {
      await this.queues.enqueueExport({
        jobId: row.id,
        userId,
        resource: dto.resource,
        format: dto.format,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.exportJob.update({
        where: { id: row.id },
        data: { status: "failed", error: message, completedAt: new Date() },
      });
      throw error;
    }

    return mapExportJob({ ...row, status: "queued" });
  }

  async listExports(userId: string, query: PageQuery): Promise<Paginated<ExportJobRecord>> {
    const { page, pageSize, skip, take } = pageParams(query);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.exportJob.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      this.prisma.exportJob.count({ where: { userId } }),
    ]);
    return paginate(rows.map(mapExportJob), total, page, pageSize);
  }

  async getExport(userId: string, id: string): Promise<ExportJobRecord> {
    const row = await this.prisma.exportJob.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException("Export job not found");
    return mapExportJob(row);
  }

  async downloadExport(userId: string, id: string) {
    const job = await this.getExport(userId, id);
    if (job.status !== "completed") {
      throw new BadRequestException("This export is not ready to download yet.");
    }

    const row = await this.prisma.exportJob.findFirst({
      where: { id, userId },
      select: { filePath: true },
    });
    if (!row?.filePath || !existsSync(row.filePath)) {
      throw new NotFoundException("The export file is no longer available.");
    }

    return {
      path: row.filePath,
      fileName: job.fileName,
    };
  }

  async removeExport(userId: string, id: string) {
    const job = await this.getExport(userId, id);
    const row = await this.prisma.exportJob.findFirst({
      where: { id, userId },
      select: { filePath: true },
    });
    await this.prisma.exportJob.delete({ where: { id } });
    if (row?.filePath && existsSync(row.filePath)) {
      try {
        await unlink(row.filePath);
      } catch {
        /* The database record is gone; a stale file is harmless. */
      }
    }
    return { id, resource: job.resource, deleted: true };
  }

  /** Notifies the requesting user when a queued job finishes. */
  async jobNotification(
    userId: string,
    input: { title: string; body: string; href: string },
  ) {
    await this.notifications.deliver({
      userId,
      type: "job",
      title: input.title,
      body: input.body,
      href: input.href,
    });
  }

  filePathFor(id: string, format: string) {
    return exportFilePath(id, format);
  }
}
