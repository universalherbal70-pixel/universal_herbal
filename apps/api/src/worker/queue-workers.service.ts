import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Worker, type ConnectionOptions } from "bullmq";
import { ExportProcessor } from "../data-jobs/export.processor";
import { ImportProcessor } from "../data-jobs/import.processor";
import { BulkMailService } from "../mail/bulk-mail.service";
import { sendGreeting } from "../whatsapp.controller";
import { NotificationProcessor } from "../notifications/notification.processor";
import {
  BulkMailJobData,
  ExportJobData,
  ImportJobData,
  NotificationJobData,
  QUEUE_NAMES,
} from "../queue/queue.types";

@Injectable()
export class QueueWorkers implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueWorkers.name);
  private readonly workers: Array<Worker> = [];

  constructor(
    private readonly config: ConfigService,
    private readonly notifications: NotificationProcessor,
    private readonly imports: ImportProcessor,
    private readonly exports: ExportProcessor,
    private readonly mail: BulkMailService,
  ) {}

  onModuleInit() {
    const url = this.config.get<string>("REDIS_URL")?.trim() || "redis://localhost:6379";
    const prefix = this.config.get<string>("REDIS_PREFIX")?.trim() || "uh";
    const concurrency = Math.max(1, Number(this.config.get("WORKER_CONCURRENCY")) || 5);
    // Workers need an unlimited retry setting because BullMQ uses blocking reads.
    const connection: ConnectionOptions = {
      url,
      maxRetriesPerRequest: null,
    };

    const options = { connection, prefix, concurrency };

    this.workers.push(
      new Worker<{ phoneId: string; to: string }>(
        QUEUE_NAMES.whatsapp,
        (job) => sendGreeting(job.data, this.config),
        options,
      ),
      new Worker<NotificationJobData>(
        QUEUE_NAMES.notifications,
        (job) => this.notifications.process(job),
        options,
      ),
      new Worker<ImportJobData>(
        QUEUE_NAMES.imports,
        (job) => this.imports.process(job),
        { ...options, concurrency: 2 },
      ),
      new Worker<ExportJobData>(
        QUEUE_NAMES.exports,
        (job) => this.exports.process(job),
        options,
      ),
    );

    if (this.mail.deliveryAvailable()) {
      this.workers.push(new Worker<BulkMailJobData>(
        QUEUE_NAMES.mail,
        (job) => this.mail.deliver(job.data.campaignId),
        { ...options, concurrency: 1 },
      ));
    }

    for (const worker of this.workers) {
      worker.on("error", (error: Error) => {
        this.logger.error(`Worker ${worker.name} error: ${error.message}`);
      });
      worker.on("ready", () => {
        this.logger.log(`Worker ${worker.name} connected to ${url}`);
      });
    }

    this.logger.log(`Listening on ${this.workers.length} BullMQ queues`);
  }

  async onModuleDestroy() {
    await Promise.all(
      this.workers.map(async (worker) => {
        try {
          await worker.close();
        } catch (error) {
          this.logger.warn(
            `Error closing worker ${worker.name}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }),
    );
    this.workers.length = 0;
  }
}
