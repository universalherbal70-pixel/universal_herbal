import {
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  Notification,
  NotificationPreferences,
  Paginated,
} from "@herbal/types";
import { pageParams, paginate, type PageQuery } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { QueueService } from "../queue/queue.service";
import type { NotificationJobData } from "../queue/queue.types";
import { CreateNotificationDto } from "./dto/notification.dto";
import { mapNotification, toJsonValue } from "./notification.mapper";

export interface NotificationQuery extends PageQuery {
  unread?: string | boolean;
}

const WORKSPACE_SETTINGS_ID = "workspace";
const DEFAULT_PREFERENCES: NotificationPreferences = { inApp: true, email: false };

type NotificationInput = CreateNotificationDto;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
    private readonly config: ConfigService,
  ) {}

  async list(userId: string, query: NotificationQuery): Promise<Paginated<Notification>> {
    const { page, pageSize, skip, take } = pageParams(query);
    const unread = query.unread === true || query.unread === "true";
    const where = {
      userId,
      ...(unread ? { readAt: null } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return paginate(rows.map(mapNotification), total, page, pageSize);
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { count };
  }

  async preferences(userId: string): Promise<NotificationPreferences> {
    const row = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (!row) return { ...DEFAULT_PREFERENCES };
    return { inApp: row.inApp, email: row.email };
  }

  async updatePreferences(
    userId: string,
    patch: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> {
    const current = await this.preferences(userId);
    const next = { ...current, ...patch };
    await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...next },
      update: next,
    });
    return next;
  }

  async enqueue(input: NotificationInput, userId: string) {
    const jobId = await this.queues.enqueueNotification({
      userId,
      type: input.type || "message",
      title: input.title,
      body: input.body,
      ...(input.href ? { href: input.href } : {}),
      ...(input.data ? { data: input.data } : {}),
    });
    return { jobId, status: "queued" as const };
  }

  /** Called by the BullMQ worker. Returns null when the user opted out. */
  async deliver(data: NotificationJobData): Promise<Notification | null> {
    const preferences = await this.preferences(data.userId);
    if (!preferences.inApp) return null;

    if (data.settingKey) {
      const settings = await this.prisma.workspaceSetting.findUnique({
        where: { id: WORKSPACE_SETTINGS_ID },
      });
      if (settings && !settings[data.settingKey]) return null;
    }

    const row = await this.prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body,
        href: data.href,
        data: toJsonValue(data.data),
      },
    });

    if (preferences.email) await this.sendEmailHook(data);
    return mapNotification(row);
  }

  private async sendEmailHook(data: NotificationJobData) {
    const url = this.config.get<string>("NOTIFICATION_EMAIL_WEBHOOK_URL")?.trim();
    if (!url) return;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: data.userId,
          subject: data.title,
          message: data.body,
          href: data.href,
        }),
      });
      if (!response.ok) {
        this.logger.warn(`Email webhook returned ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(
        `Email webhook failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async markRead(userId: string, id: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date() },
    });
    if (!result.count) throw new NotFoundException("Notification not found");
    return { id, read: true };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async remove(userId: string, id: string) {
    const result = await this.prisma.notification.deleteMany({
      where: { id, userId },
    });
    if (!result.count) throw new NotFoundException("Notification not found");
    return { id, deleted: true };
  }
}
