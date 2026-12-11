import {
  BadRequestException,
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
import type { CreateCustomerReminderDto, CreateNotificationDto } from "./dto/notification.dto";
import { mapNotification, toJsonValue } from "./notification.mapper";

export interface NotificationQuery extends PageQuery {
  unread?: string | boolean;
  type?: string;
}

const WORKSPACE_SETTINGS_ID = "workspace";
const DEFAULT_PREFERENCES: NotificationPreferences = { inApp: true, email: false };

const sampleNotifications = [
  { key: "follow-up", title: "Customer follow-up", body: "Example reminder to call a customer about their next order.", href: "/customers" },
  { key: "lead", title: "New lead", body: "Example alert to review an inquiry and assign a lead owner.", href: "/leads" },
  { key: "order", title: "Order update", body: "Example alert to check the packing status of an order.", href: "/orders" },
  { key: "payment", title: "Payment follow-up", body: "Example reminder to check an outstanding payment.", href: "/payments" },
  { key: "stock", title: "Low stock", body: "Example alert to review inventory at its reorder level.", href: "/inventory" },
  { key: "import", title: "Import complete", body: "Example alert to review the results of a customer import.", href: "/settings?tab=data" },
  { key: "export", title: "Export ready", body: "Example alert to check a completed CRM export.", href: "/settings?tab=data" },
  { key: "marketing", title: "Marketing review", body: "Example reminder to check which channels brought in leads.", href: "/marketing" },
];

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
      ...(typeof query.type === "string" && query.type ? { type: query.type } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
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

  async addSamples(userId: string) {
    if (!(await this.preferences(userId)).inApp) {
      throw new BadRequestException("Turn on in-app notifications before adding samples.");
    }

    const { count } = await this.prisma.notification.createMany({
      data: sampleNotifications.map(({ key, title, body, href }) => ({
        id: `sample:${userId}:${key}`,
        userId,
        type: "sample",
        title: `Sample: ${title}`,
        body,
        href,
      })),
      skipDuplicates: true,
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
    const { inApp, email } = patch;
    const row = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        inApp: inApp ?? DEFAULT_PREFERENCES.inApp,
        email: email ?? DEFAULT_PREFERENCES.email,
      },
      update: patch,
    });
    return { inApp: row.inApp, email: row.email };
  }

  async enqueue(input: CreateNotificationDto, userId: string) {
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

  async createCustomerReminder(input: CreateCustomerReminderDto, userId: string) {
    const body = input.message.trim();
    if (!body) throw new BadRequestException("Enter a reminder message.");

    const remindAt = input.remindAt ? new Date(input.remindAt) : null;
    if (remindAt && !(remindAt.getTime() > Date.now())) {
      throw new BadRequestException("Choose a reminder time in the future.");
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: input.customerId },
      select: { id: true, name: true },
    });
    if (!customer) throw new NotFoundException("Customer not found");

    const data: NotificationJobData = {
      userId,
      type: "customer-reminder",
      title: `Follow up with ${customer.name}`,
      body,
      href: `/customers/${encodeURIComponent(customer.id)}`,
    };

    if (!remindAt) {
      const notification = await this.deliver(data);
      if (notification) return { status: "delivered" as const };
    } else if ((await this.preferences(userId)).inApp) {
      await this.queues.enqueueNotification(data, Math.max(0, remindAt.getTime() - Date.now()));
      return { status: "scheduled" as const, remindAt: remindAt.toISOString() };
    }

    throw new BadRequestException("Turn on in-app notifications in Settings before adding a reminder.");
  }

  /** Called by the BullMQ worker. Returns null when the user opted out. */
  async deliver(data: NotificationJobData): Promise<Notification | null> {
    const preferences = await this.preferences(data.userId);
    if (!preferences.inApp) return null;

    if (data.settingKey) {
      const settings = await this.prisma.workspaceSetting.findUnique({
        where: { id: WORKSPACE_SETTINGS_ID },
      });
      if (!settings?.[data.settingKey]) return null;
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
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count && !(await this.prisma.notification.findFirst({ where: { id, userId }, select: { id: true } }))) {
      throw new NotFoundException("Notification not found");
    }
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
