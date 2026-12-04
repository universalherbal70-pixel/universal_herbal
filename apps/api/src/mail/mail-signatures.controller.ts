import { Body, Controller, Get, Param, Post, Put } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { SaveMailSignatureDto } from "./mail-signatures.dto";
import { MailSignaturesService } from "./mail-signatures.service";

@Controller("mail/signatures")
export class MailSignaturesController {
  constructor(private readonly signatures: MailSignaturesService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.signatures.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() dto: SaveMailSignatureDto) {
    return this.signatures.save(user.id, dto);
  }

  @Put(":id")
  update(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: SaveMailSignatureDto) {
    return this.signatures.save(user.id, dto, id);
  }
}
