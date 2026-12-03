import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import type { MetricKey, SessionUser, WorkspaceCharts, WorkspaceSettings } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { Public } from "../common/public.decorator";
import { LogSalesActivityDto, UpdateMetricDto, UpdateWorkspaceSettingsDto } from "./dto/insights.dto";
import { InsightsService } from "./insights.service";

@Controller("insights")
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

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
  salesActivity(@CurrentUser() user: SessionUser) {
    return this.insights.salesActivity(user.id);
  }

  @Post("sales-activity")
  logSalesActivity(@CurrentUser() user: SessionUser, @Body() dto: LogSalesActivityDto) {
    return this.insights.logSalesActivity(user, dto);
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
  updateMetric(@Param("key") key: MetricKey, @Body() dto: UpdateMetricDto) {
    return this.insights.updateMetric(key, dto.points);
  }

  @Delete("metrics/:key")
  deleteMetric(@Param("key") key: MetricKey) {
    return this.insights.deleteMetric(key);
  }

  @Get("settings")
  settings(): Promise<WorkspaceSettings> {
    return this.insights.settings();
  }

  @Put("settings")
  updateSettings(@Body() dto: UpdateWorkspaceSettingsDto): Promise<WorkspaceSettings> {
    return this.insights.updateSettings(dto);
  }

  @Get("dashboard")
  dashboard(@CurrentUser() user: SessionUser) {
    return this.insights.dashboard(user.id);
  }
}
