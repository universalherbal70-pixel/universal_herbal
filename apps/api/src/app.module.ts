import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { TransporterReceiptsController, TransporterSync } from "./logistics/transporter-receipts";
import { AppController } from "./app.controller";
import { WhatsAppController } from "./whatsapp.controller";
import { AccountsModule } from "./accounts/accounts.module";
import { JwtAuthGuard } from "./common/jwt-auth.guard";
import { AutomationModule } from "./automation/automation.controller";
import { AuthModule } from "./auth/auth.module";
import { ProjectsModule } from "./projects/projects.module";
import { CampaignsModule } from "./campaigns/campaigns.module";
import { CustomersModule } from "./customers/customers.module";
import { DataJobsModule } from "./data-jobs/data-jobs.module";
import { DocumentsModule } from "./documents/documents.module";
import { FinanceModule } from "./finance/finance.module";
import { InsightsModule } from "./insights/insights.module";
import { InventoryModule } from "./inventory/inventory.module";
import { LeadsModule } from "./leads/leads.module";
import { LogisticsModule } from "./logistics/logistics.controller";
import { MailModule } from "./mail/mail.module";
import { MongoModule } from "./mongo/mongo.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { OrdersModule } from "./orders/orders.module";
import { PaymentsModule } from "./payments/payments.module";
import { PrismaModule } from "./prisma/prisma.module"
import { ProductsModule } from "./products/products.module";
import { QueueModule } from "./queue/queue.module";
import { QuotesModule } from "./quotes/quotes.module";
import { SampleRequestsModule } from "./samples/sample-requests.controller";
import { SupportModule } from "./support/support.controller";
import { TasksModule } from "./tasks/tasks.module";
import { UsersModule } from "./users/users.module";

/**
 * Accepts either an inline secret or a file-backed secret (the usual Docker /
 * Kubernetes pattern). Production never falls back to a generated secret.
 */
function resolveJwtSecret(config: ConfigService): string {
  const secretFile = config.get<string>("JWT_SECRET_FILE")?.trim();
  if (secretFile) {
    try {
      const secret = readFileSync(secretFile, "utf8").trim();
      if (!secret) throw new Error("file is empty");
      return secret;
    } catch (error) {
      throw new Error(
        `JWT_SECRET_FILE could not be read (${secretFile}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  const secret = config.get<string>("JWT_SECRET")?.trim();
  if (secret) return secret;

  if (config.get<string>("NODE_ENV") !== "production") {
    console.warn(
      "JWT_SECRET is not set; using a temporary development secret. Access tokens will be invalidated on restart.",
    );
    return randomBytes(48).toString("hex");
  }

  throw new Error(
    "JWT_SECRET is required. Set JWT_SECRET or JWT_SECRET_FILE (for Docker/Kubernetes secrets) before starting the API.",
  );
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtSecret(config),
        signOptions: { expiresIn: "12h" },
      }),
    }),
    PrismaModule,
    MongoModule,
    QueueModule,
    AuthModule,
    AutomationModule,
    CampaignsModule,
    ProjectsModule,
    QuotesModule,
    UsersModule,
    CustomersModule,
    AccountsModule,
    LeadsModule,
    ProductsModule,
    InventoryModule,
    LogisticsModule,
    OrdersModule,
    PaymentsModule,
    InsightsModule,
    NotificationsModule,
    DataJobsModule,
    DocumentsModule,
    FinanceModule,
    MailModule,
    TasksModule,
    SupportModule,
    SampleRequestsModule,
  ],
  controllers: [AppController, TransporterReceiptsController, WhatsAppController],
  providers: [TransporterSync, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
