import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { ApproveUserDto, CreateUserDto, RenameUserDto, UpdateProfileDto } from "./dto/user.dto";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async findAll(@CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.users.listSalesAccounts();
  }

  @Get("requests/pending")
  async pending(@CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.users.pendingRequests();
  }

  @Post("requests/:id/approve")
  async approve(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: ApproveUserDto) {
    await this.users.requireAdmin(user.id);
    return this.users.approveRequest(id, dto.role);
  }

  @Delete("requests/:id")
  async decline(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    await this.users.requireAdmin(user.id);
    return this.users.declineRequest(id);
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

  @Patch(":id")
  async rename(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: RenameUserDto) {
    await this.users.requireAdmin(user.id);
    return this.users.renameManaged(id, dto.name);
  }

  @Delete(":id")
  async remove(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    await this.users.requireAdmin(user.id);
    return this.users.deleteManaged(id, user.id);
  }

  @Get(":id")
  async findOne(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    if (user.id === id) return this.users.findOne(id);
    await this.users.requireAdmin(user.id);
    return this.users.findOne(id, true);
  }
}
