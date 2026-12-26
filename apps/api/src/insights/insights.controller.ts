import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import type { MetricKey, SessionUser, WorkspaceCharts, WorkspaceSettings } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { Public } from "../common/public.decorator";
import { MeetingCommentDto, EditActivityDto, LogSalesActivityDto, SaveCallDto, SaveMeetingDto, UpdateMetricDto, UpdateWorkspaceSettingsDto } from "./dto/insights.dto";
import { UsersService } from "../users/users.service";
import { InsightsService } from "./insights.service";

@Controller("insights")
export class InsightsController {
  constructor(private readonly insights: InsightsService, private readonly users: UsersService) {}

  @Get("summary")
  summary() {
    return this.insights.summary();
  }

  @Get("kpis")
  kpis() {
    return this.insights.kpis();
  }

  @Get("revenue")
  revenue() {
    return this.insights.revenueSeries(12);
  }

  @Get("categories")
  categories() {
    return this.insights.categories();
  }

  @Get("regions")
  regions() {
    return this.insights.regions();
  }

  @Get("activity")
  activity(@Query("limit") limit?: string) {
    return this.insights.activity(Number(limit) || 10);
  }

  @Get("sales-activity")
  salesActivity(@CurrentUser() user: SessionUser, @Query("history") history?: string) {
    return this.insights.salesActivity(user.id, history === "true");
  }

  @Delete("sales-activity/:id")
  deleteActivity(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.insights.deleteActivity(user, id);
  }

  @Put("sales-activity/:id")
  editActivity(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: EditActivityDto) {
    return this.insights.editActivity(user, id, dto);
  }

  @Post("sales-activity")
  logSalesActivity(@CurrentUser() user: SessionUser, @Body() dto: LogSalesActivityDto) {
    return this.insights.logSalesActivity(user, dto);
  }

  @Get("meetings")
  meetings(@CurrentUser() user: SessionUser) {
    return this.insights.meetings(user.id);
  }

  @Post("meetings")
  scheduleMeeting(@CurrentUser() user: SessionUser, @Body() dto: SaveMeetingDto) {
    return this.insights.saveMeeting(user, dto);
  }

  @Post("meetings/:id/comments")
  commentOnMeeting(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: MeetingCommentDto) {
    return this.insights.commentOnMeeting(user, id, dto.text);
  }

  @Put("meetings/:id")
  updateMeeting(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: SaveMeetingDto) {
    return this.insights.saveMeeting(user, dto, id);
  }

  @Get("calls")
  calls(@CurrentUser() user: SessionUser) {
    return this.insights.calls(user.id);
  }

  @Post("calls")
  createCall(@CurrentUser() user: SessionUser, @Body() dto: SaveCallDto) {
    return this.insights.saveCall(user, dto);
  }

  @Put("calls/:id")
  updateCall(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() dto: SaveCallDto) {
    return this.insights.saveCall(user, dto, id);
  }

  @Get("charts")
  charts(): Promise<WorkspaceCharts> {
    return this.insights.charts();
  }

  @Public()
  @Get("charts/weekly")
  weeklyRevenue() {
    return this.insights.charts().then((charts) => charts.weeklyRevenue);
  }

  @Get("metrics")
  metrics(): Promise<WorkspaceCharts> {
    return this.insights.metrics();
  }

  @Put("metrics/:key")
  async updateMetric(@Param("key") key: MetricKey, @Body() dto: UpdateMetricDto, @CurrentUser() user: SessionUser) {
    if (key === "monthlyTargets") await this.users.requireAdmin(user.id);
    return this.insights.updateMetric(key, dto.points);
  }

  @Delete("metrics/:key")
  async deleteMetric(@Param("key") key: MetricKey, @CurrentUser() user: SessionUser) {
    if (key === "monthlyTargets") await this.users.requireAdmin(user.id);
    return this.insights.deleteMetric(key);
  }

  @Get("settings")
  settings(): Promise<WorkspaceSettings> {
    return this.insights.settings();
  }

  @Put("settings")
  async updateSettings(@Body() dto: UpdateWorkspaceSettingsDto, @CurrentUser() user: SessionUser): Promise<WorkspaceSettings> {
    await this.users.requireAdmin(user.id);
    return this.insights.updateSettings(dto);
  }

  @Get("dashboard")
  dashboard(@CurrentUser() user: SessionUser) {
    return this.insights.dashboard(user.id);
  }
}
