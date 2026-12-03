import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import type { PageQuery } from "../common/pagination";
import { CreateBusinessAccountDto } from "./accounts.dto";
import { AccountsService } from "./accounts.service";

@Controller("accounts")
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  list(@Query() query: PageQuery) {
    return this.accounts.list(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.accounts.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateBusinessAccountDto, @CurrentUser() user: SessionUser) {
    return this.accounts.create(dto, user.id);
  }
}
