import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { InsightsController } from "./insights.controller";
import { InsightsService } from "./insights.service";

import { MailModule } from "../mail/mail.module";
import { TasksModule } from "../tasks/tasks.module";
import { ActivityFeedController } from "./activity-feed.controller";

@Module({
  imports: [UsersModule, MailModule, TasksModule],
  controllers: [InsightsController, ActivityFeedController],
  providers: [InsightsService],
  exports: [InsightsService],
})
export class InsightsModule {}
