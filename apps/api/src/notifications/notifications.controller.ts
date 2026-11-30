import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import type { NotificationPreferences } from "@herbal/types";
import {
  CreateNotificationDto,
  UpdateNotificationPreferencesDto,
} from "./dto/notification.dto";
import { NotificationsService, type NotificationQuery } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  findAll(@Query() query: NotificationQuery, @CurrentUser() user: SessionUser) {
    return this.notifications.list(user.id, query);
  }

  @Get("unread-count")
  unreadCount(@CurrentUser() user: SessionUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Get("preferences")
  preferences(@CurrentUser() user: SessionUser) {
    return this.notifications.preferences(user.id);
  }

  @Put("preferences")
  updatePreferences(
    @Body() dto: UpdateNotificationPreferencesDto,
    @CurrentUser() user: SessionUser,
  ): Promise<NotificationPreferences> {
    return this.notifications.updatePreferences(user.id, dto);
  }

  @Post()
  @HttpCode(202)
  create(@Body() dto: CreateNotificationDto, @CurrentUser() user: SessionUser) {
    return this.notifications.enqueue(dto, user.id);
  }

  @Patch("read-all")
  readAll(@CurrentUser() user: SessionUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Patch(":id/read")
  markRead(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.notifications.markRead(user.id, id);
  }

  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.notifications.remove(user.id, id);
  }
}
