import { Controller, Get, Header, ServiceUnavailableException } from "@nestjs/common";
import type { ActivityFeed, SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { MailService } from "../mail/mail.service";
import { TasksService } from "../tasks/tasks.service";
import { InsightsService } from "./insights.service";

@Controller("insights")
export class ActivityFeedController {
  constructor(
    private readonly insights: InsightsService,
    private readonly tasks: TasksService,
    private readonly mail: MailService,
  ) {}

  @Get("all-activities")
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() user: SessionUser): Promise<ActivityFeed> {
    const [logs, tasks, mail] = await Promise.allSettled([
      this.insights.salesActivity(user.id, true),
      this.tasks.list({}, user.id),
      this.mail.list(user.id),
    ]);
    const unavailable: string[] = [];
    if (logs.status === "rejected") unavailable.push("activity logs");
    if (tasks.status === "rejected") unavailable.push("tasks");
    if (mail.status === "rejected") unavailable.push("email");
    if (unavailable.length === 3) throw new ServiceUnavailableException("Could not load activities.");

    const records = tasks.status === "fulfilled" ? tasks.value : [];
    const messages = mail.status === "fulfilled" ? mail.value : [];
    const taskIds = new Set(records.map(task => task.id));
    const trashed = new Set(messages.filter(message => message.trashed).map(message => message.id));
    const history = logs.status === "fulfilled" ? logs.value : { entries: [], now: new Date().toISOString() };
    return {
      entries: history.entries.filter(entry =>
        !trashed.has(entry.id) && !(entry.kind === "task" && taskIds.has(entry.id))),
      tasks: records,
      mail: messages.filter(message => !message.trashed),
      now: history.now,
      unavailable,
    };
  }
}
