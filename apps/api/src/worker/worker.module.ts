import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DataJobsModule } from "../data-jobs/data-jobs.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { QueueModule } from "../queue/queue.module";
import { QueueWorkers } from "./queue-workers.service";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    QueueModule,
    NotificationsModule,
    DataJobsModule,
  ],
  providers: [QueueWorkers],
})
export class WorkerModule {}
