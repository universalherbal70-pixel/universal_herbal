import { Module } from "@nestjs/common";
import { BulkMailController } from "./bulk-mail.controller";
import { BulkMailService } from "./bulk-mail.service";
import { MailSignaturesController } from "./mail-signatures.controller";
import { MailSignaturesService } from "./mail-signatures.service";
import { MailTrackingController } from "./mail-tracking.controller";
import { MailTrackingService } from "./mail-tracking.service";
import { MailTransport } from "./mail-transport";
import { MailController } from "./mail.controller";
import { MailService } from "./mail.service";

@Module({
  controllers: [MailController, BulkMailController, MailTrackingController, MailSignaturesController],
  providers: [MailService, BulkMailService, MailTrackingService, MailSignaturesService, MailTransport],
  exports: [BulkMailService, MailService],
})
export class MailModule {}
