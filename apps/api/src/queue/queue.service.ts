import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue, type ConnectionOptions, type JobsOptions } from "bullmq";
import {
  BulkMailJobData,
  ExportJobData,
  ImportJobData,
  NotificationJobData,
  QUEUE_NAMES,
} from "./queue.types";

const DEFAULT_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 1000 },
  removeOnComplete: 100,
  removeOnFail: 100,
};

/** HTTP requests must not hang while ioredis keeps reconnecting. */
const READY_TIMEOUT_MS = 2_000;

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection: ConnectionOptions;
  private readonly prefix: string;
  private readonly queues = new Map<string, Queue>();

  constructor(config: ConfigService) {
    const url = config.get<string>("REDIS_URL")?.trim() || "redis://localhost:6379";
    this.prefix = config.get<string>("REDIS_PREFIX")?.trim() || "uh";
    this.connection = {
      url,
      // Commands are sent only after waitUntilReady() below resolves, so a dead
      // Redis instance fails the HTTP request instead of queueing commands forever.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    };
  }

  private getQueue(name: string): Queue {
    const existing = this.queues.get(name);
    if (existing) return existing;

    const queue = new Queue(name, {
      connection: this.connection,
      prefix: this.prefix,
      defaultJobOptions: DEFAULT_OPTIONS,
    });
    queue.on("error", (error: Error) => {
      this.logger.warn(`Queue ${name}: ${error.message}`);
    });
    this.queues.set(name, queue);
    return queue;
  }

  private async waitUntilReady(queue: Queue): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        queue.waitUntilReady(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("Redis did not become ready in time")),
            READY_TIMEOUT_MS,
          );
          timer.unref();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async add<T>(name: string, jobName: string, data: T, delay = 0, options?: JobsOptions): Promise<string> {
    try {
      const queue = this.getQueue(name);
      await this.waitUntilReady(queue);
      const job = await queue.add(jobName, data, { delay, ...options });
      return String(job.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Could not queue ${jobName}: ${message}`);
      throw new ServiceUnavailableException(
        "The background worker is unavailable. Check that Redis is running.",
      );
    }
  }

  enqueueGreeting(jobId: string, data: { phoneId: string; to: string }) {
    return this.add(QUEUE_NAMES.whatsapp, "greeting", data, 0, {
      jobId, removeOnComplete: { age: 8 * 86400 }, removeOnFail: { age: 8 * 86400 },
    });
  }

  enqueueNotification(data: NotificationJobData, delay?: number) {
    return this.add(QUEUE_NAMES.notifications, "deliver", data, delay);
  }

  enqueueImport(data: ImportJobData) {
    return this.add(QUEUE_NAMES.imports, "run", data);
  }

  enqueueExport(data: ExportJobData) {
    return this.add(QUEUE_NAMES.exports, "run", data);
  }

  enqueueBulkMail(data: BulkMailJobData, delay: number) {
    return this.add(QUEUE_NAMES.mail, "deliver", data, delay, { jobId: data.campaignId, attempts: 1 });
  }

  async onModuleDestroy() {
    await Promise.all(
      [...this.queues.values()].map(async (queue) => {
        try {
          await queue.close();
        } catch {
          /* Redis may already be gone during shutdown. */
        }
      }),
    );
    this.queues.clear();
  }
}
