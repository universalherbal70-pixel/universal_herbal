import { Module } from "@nestjs/common";
import { NotificationProcessor } from "./notification.processor";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationProcessor],
  exports: [NotificationsService, NotificationProcessor],
})
export class NotificationsModule {}
