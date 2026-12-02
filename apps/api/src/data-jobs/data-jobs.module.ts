import { Module } from "@nestjs/common";
import { NotificationsModule } from "../notifications/notifications.module";
import { UsersModule } from "../users/users.module";
import { DataJobsController } from "./data-jobs.controller";
import { DataJobsService } from "./data-jobs.service";
import { ExportProcessor } from "./export.processor";
import { ImportProcessor } from "./import.processor";

@Module({
  imports: [NotificationsModule, UsersModule],
  controllers: [DataJobsController],
  providers: [DataJobsService, ImportProcessor, ExportProcessor],
  exports: [DataJobsService, ImportProcessor, ExportProcessor],
})
export class DataJobsModule {}
