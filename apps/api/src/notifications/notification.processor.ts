import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";
import type { Notification } from "@herbal/types";
import type { NotificationJobData } from "../queue/queue.types";
import { NotificationsService } from "./notifications.service";

@Injectable()
export class NotificationProcessor {
  constructor(private readonly notifications: NotificationsService) {}

  async process(job: Job<NotificationJobData>): Promise<Notification | null> {
    return this.notifications.deliver(job.data);
  }
}
