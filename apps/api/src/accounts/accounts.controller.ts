import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import type { PageQuery } from "../common/pagination";
import { UsersService } from "../users/users.service";
import { CreateBusinessAccountDto, UpdateBusinessAccountDto } from "./accounts.dto";
import { AccountsService } from "./accounts.service";

@Controller("accounts")
export class AccountsController {
  constructor(private readonly accounts: AccountsService, private readonly users: UsersService) {}

  @Get()
  list(@Query() query: PageQuery) {
    return this.accounts.list(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.accounts.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateBusinessAccountDto, @CurrentUser() user: SessionUser,
    @Query("existingDealId") existingDealId?: string,
    @Query("customerId") customerId?: string) {
    return this.accounts.create(dto, user.id, existingDealId, customerId);
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateBusinessAccountDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.accounts.update(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.accounts.remove(id);
  }
}
