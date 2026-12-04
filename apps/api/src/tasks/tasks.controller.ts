import { Body, Controller, Get, Param, Patch, Post, Put, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { SaveTaskDto, TaskQuery, TaskStatusDto } from "./tasks.dto";
import { TasksService } from "./tasks.service";

@Controller("tasks")
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  list(@Query() query: TaskQuery, @CurrentUser() user: SessionUser) {
    return this.tasks.list(query, user.id);
  }

  @Post()
  create(@Body() dto: SaveTaskDto, @CurrentUser() user: SessionUser) {
    return this.tasks.save(dto, user.id);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() dto: SaveTaskDto, @CurrentUser() user: SessionUser) {
    return this.tasks.save(dto, user.id, id);
  }

  @Patch(":id/status")
  changeStatus(@Param("id") id: string, @Body() dto: TaskStatusDto, @CurrentUser() user: SessionUser) {
    return this.tasks.changeStatus(id, dto.status, user.id);
  }
}
