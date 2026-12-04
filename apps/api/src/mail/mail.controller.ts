import { Body, Controller, Get, Param, Patch, Post, Put } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { SaveMailDto, UpdateMailDto } from "./mail.dto";
import { MailService } from "./mail.service";

@Controller("mail")
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.mail.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() dto: SaveMailDto) {
    return this.mail.save(user, dto);
  }

  @Put(":id")
  edit(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: SaveMailDto) {
    return this.mail.save(user, dto, id);
  }

  @Patch()
  change(@CurrentUser() user: SessionUser, @Body() dto: UpdateMailDto) {
    return this.mail.change(user.id, dto);
  }
}
