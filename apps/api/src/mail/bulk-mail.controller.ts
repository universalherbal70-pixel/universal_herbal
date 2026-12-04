import { Body, Controller, Get, Param, Post, Put } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { BulkMailDto } from "./bulk-mail.dto";
import { BulkMailService } from "./bulk-mail.service";

@Controller("mail/bulk")
export class BulkMailController {
  constructor(private readonly mail: BulkMailService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.mail.list(user.id);
  }

  @Get("recipients")
  recipients() {
    return this.mail.recipients();
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() dto: BulkMailDto) {
    return this.mail.save(user, dto);
  }

  @Put(":id")
  update(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: BulkMailDto) {
    return this.mail.save(user, dto, id);
  }

  @Post(":id/send")
  send(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.mail.queue(user.id, id);
  }
}
