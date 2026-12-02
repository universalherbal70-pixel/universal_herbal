import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { CreateUserDto, UpdateProfileDto } from "./dto/user.dto";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async findAll(@CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.users.listSalesAccounts();
  }

  @Get("me")
  me(@CurrentUser() user: SessionUser) {
    return this.users.findOne(user.id);
  }

  @Patch("me")
  updateMe(@CurrentUser() user: SessionUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.id, dto);
  }

  @Post()
  async create(@CurrentUser() user: SessionUser, @Body() dto: CreateUserDto) {
    await this.users.requireAdmin(user.id);
    return this.users.create(dto);
  }

  @Get(":id")
  async findOne(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    if (user.id === id) return this.users.findOne(id);
    await this.users.requireAdmin(user.id);
    return this.users.findOne(id, true);
  }
}
