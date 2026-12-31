import { hasAdminAccess } from "@herbal/types";
import { chemicalProductCategories, isChemicalCategory } from "@herbal/types";
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Activity, WorkspaceSetting } from "@prisma/client";
import type {
  CallDetails,
  CategorySales,
  ChartPoint,
  TaskLink,
  TaskRecordKind,
  InsightsSummary,
  Kpi,
  MetricKey,
  MeetingDetails,
  MonthlyTarget,
  RegionSales,
  SalesActivityEntry,
  SalesActivityKind,
  SalesRepPerformance,
  SessionUser,
  User,
  WorkspaceCharts,
  WorkspaceSettings,
} from "@herbal/types";
import { mapActivity, mapOrder, mapProduct } from "../common/mappers";
import { MetricModel } from "../mongo/metric.model";
import { MongoService } from "../mongo/mongo.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { salesActivityKinds, type EditActivityDto, type LogSalesActivityDto, type SaveCallDto, type SaveMeetingDto, type UpdateWorkspaceSettingsDto } from "./dto/insights.dto";

const METRIC_KEYS: MetricKey[] = ["weeklyRevenue", "monthlyTargets", "customerGrowth"];
const WORKSPACE_SETTINGS_ID = "workspace";
const NEUTRAL_ACCENT = "#C9C2B2";
const SALES_ACTIVITY_PREFIX = "sales-activity:";
const scheduledCallKind = SALES_ACTIVITY_PREFIX + "call-scheduled";
const salesActivityDbKinds = [...salesActivityKinds.map((kind) => SALES_ACTIVITY_PREFIX + kind), scheduledCallKind];
const callKinds = salesActivityDbKinds.filter((kind) => kind.startsWith(SALES_ACTIVITY_PREFIX + "call-"));
const callKindByOutcome = {
  scheduled: "call-scheduled",
  connected: "call-connected",
  "demo-booked": "call-connected",
  "no-answer": "call-no-answer",
  voicemail: "call-other",
  other: "call-other",
} as const;

const meetingKind = SALES_ACTIVITY_PREFIX + "meeting";
const salesRecordPaths = { lead: "leads", deal: "deals", company: "accounts", contact: "customers" } as const;

function mapSalesActivity(row: Activity, link?: TaskLink): SalesActivityEntry {
  const quotation = row.emailFolder === "sent" && (row.emailDetails as { quoteSummary?: string } | null)?.quoteSummary;
  const meeting = row.meetingStartsAt && row.meetingDetails
    ? { ...(row.meetingDetails as Omit<MeetingDetails, "startsAt">), startsAt: row.meetingStartsAt.toISOString() }
    : undefined;
  const call = row.callAt && row.callDetails
    ? { ...(row.callDetails as Omit<CallDetails, "when">), when: row.callAt.toISOString() }
    : undefined;
  return {
    id: row.id,
    kind: row.kind.slice(SALES_ACTIVITY_PREFIX.length) as SalesActivityKind,
    title: quotation ? "Quotation sent - " + row.title : row.title,
    detail: quotation ? quotation + "\n" + row.detail : row.detail,
    actor: row.actor,
    actorId: row.actorId ?? "",
    createdAt: row.createdAt.toISOString(),
    meeting,
    meetingComments: (row.meetingDetails as { comments?: SalesActivityEntry["meetingComments"] } | null)?.comments,
    call,
    link,
  };
}

const EMPTY_SETTINGS: WorkspaceSettings = {
  name: "",
  email: "",
  phone: "",
  businessName: "",
  gstin: "",
  address: "",
  currency: "INR",
  lowStockAlerts: false,
  weeklyDigest: false,
  orderNotifications: false,
};

const CATEGORY_META = new Map<string, { label: string; accent: string }>(
  chemicalProductCategories.map(({ id, label, accent }) => [id, { label, accent }]),
);
CATEGORY_META.set("legacy", { label: "Legacy Catalogue", accent: "#7d889b" });

const STATE_REGION: Record<string, string> = {
  Maharashtra: "West India",
  Gujarat: "West India",
  Goa: "West India",
  Rajasthan: "North India",
  Delhi: "North India",
  Haryana: "North India",
  Punjab: "North India",
  "Uttar Pradesh": "North India",
  Karnataka: "South India",
  "Tamil Nadu": "South India",
  Kerala: "South India",
  Telangana: "South India",
  "Andhra Pradesh": "South India",
  "West Bengal": "East India",
  Odisha: "East India",
  Assam: "East India",
  Bihar: "East India",
};

const REGION_ACCENTS: Record<string, string> = {
  "West India": "#1F5A41",
  "South India": "#3F8E68",
  "North India": "#D9A441",
  "East India": "#A06B9A",
  Others: "#C9C2B2",
};

const monthKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}`;
const monthLabel = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", { month: "short" }).format(date);
const startOfMonth = (date: Date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth() + offset, 1);

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mongo: MongoService,
    private readonly users: UsersService,
  ) {}

  private isMetricKey(key: string): key is MetricKey {
    return METRIC_KEYS.includes(key as MetricKey);
  }

  private settingsFromRow(row: WorkspaceSetting | null): WorkspaceSettings {
    if (!row) return { ...EMPTY_SETTINGS };
    return {
      name: row.name,
      email: row.email,
      phone: row.phone,
      businessName: row.businessName,
      gstin: row.gstin ?? "",
      address: row.address,
      currency: row.currency || EMPTY_SETTINGS.currency,
      lowStockAlerts: row.lowStockAlerts,
      weeklyDigest: row.weeklyDigest,
      orderNotifications: row.orderNotifications,
    };
  }

  /** Document analytics live in MongoDB; relational metrics stay in PostgreSQL. */
  async charts(): Promise<WorkspaceCharts> {
    if (!this.mongo.isConnected) {
      return { weeklyRevenue: [], monthlyTargets: [], customerGrowth: [] };
    }

    const documents = await MetricModel.find({ key: { $in: METRIC_KEYS } }).lean();
    const byKey = new Map(documents.map((document) => [document.key, document.points]));

    return {
      weeklyRevenue: (byKey.get("weeklyRevenue") as ChartPoint[]) ?? [],
      monthlyTargets: (byKey.get("monthlyTargets") as MonthlyTarget[]) ?? [],
      customerGrowth: (byKey.get("customerGrowth") as ChartPoint[]) ?? [],
    };
  }

  /** Alias used by the workspace metrics endpoints. */
  metrics(): Promise<WorkspaceCharts> {
    return this.charts();
  }

  async updateMetric(
    key: string,
    points: unknown[],
  ): Promise<{ key: MetricKey; points: unknown[]; updatedAt: Date }> {
    if (!this.isMetricKey(key)) {
      throw new BadRequestException(
        `Invalid metric key "${key}" — expected one of: ${METRIC_KEYS.join(", ")}`,
      );
    }
    if (!this.mongo.isConnected) {
      throw new ServiceUnavailableException("Document storage is currently unavailable");
    }

    const updatedAt = new Date();
    await MetricModel.findOneAndUpdate(
      { key },
      { $set: { key, points, updatedAt } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    return { key, points, updatedAt };
  }

  async deleteMetric(key: string): Promise<{ ok: true }> {
    if (!this.isMetricKey(key)) {
      throw new BadRequestException(
        `Invalid metric key "${key}" — expected one of: ${METRIC_KEYS.join(", ")}`,
      );
    }
    if (!this.mongo.isConnected) {
      throw new ServiceUnavailableException("Document storage is currently unavailable");
    }

    await MetricModel.deleteOne({ key });
    return { ok: true };
  }

  async settings(): Promise<WorkspaceSettings> {
    const row = await this.prisma.workspaceSetting.findUnique({
      where: { id: WORKSPACE_SETTINGS_ID },
    });
    return this.settingsFromRow(row);
  }

  async updateSettings(dto: UpdateWorkspaceSettingsDto): Promise<WorkspaceSettings> {
    const patch = Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
    const row = await this.prisma.workspaceSetting.upsert({
      where: { id: WORKSPACE_SETTINGS_ID },
      create: { id: WORKSPACE_SETTINGS_ID, ...EMPTY_SETTINGS, ...patch },
      update: patch,
    });
    return this.settingsFromRow(row);
  }

  async revenueSeries(months = 12): Promise<ChartPoint[]> {
    const now = new Date();
    const start = startOfMonth(now, -(months + 11));
    const orders = await this.prisma.order.findMany({
      where: { status: { not: "cancelled" }, createdAt: { gte: start } },
      select: { total: true, createdAt: true },
    });

    const buckets = new Map<string, number>();
    for (const order of orders) {
      const key = monthKey(order.createdAt);
      buckets.set(key, (buckets.get(key) ?? 0) + order.total);
    }

    return Array.from({ length: months }, (_, index) => {
      const date = startOfMonth(now, -(months - 1 - index));
      const prior = startOfMonth(now, -(months - 1 - index) - 12);
      return {
        label: monthLabel(date),
        value: buckets.get(monthKey(date)) ?? 0,
        secondary: buckets.get(monthKey(prior)) ?? 0,
      };
    });
  }

  private async periodRevenue(start: Date, end: Date): Promise<number> {
    const result = await this.prisma.order.aggregate({
      where: { status: { not: "cancelled" }, createdAt: { gte: start, lt: end } },
      _sum: { total: true },
    });
    return result._sum.total ?? 0;
  }

  private async dailyRevenue(now: Date): Promise<ChartPoint[]> {
    const dayMs = 86_400_000;
    const offset = 330 * 60_000;
    const today = Math.floor((now.getTime() + offset) / dayMs);
    const firstDay = today - 6;
    const orders = await this.prisma.order.findMany({
      where: { status: { not: "cancelled" }, createdAt: { gte: new Date(firstDay * dayMs - offset), lte: now } },
      select: { total: true, createdAt: true },
    });
    const totals = new Map<number, number>();
    for (const order of orders) {
      const day = Math.floor((order.createdAt.getTime() + offset) / dayMs);
      totals.set(day, (totals.get(day) ?? 0) + order.total);
    }
    const label = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, index) => {
      const day = firstDay + index;
      return { label: label.format(new Date(day * dayMs)), value: totals.get(day) ?? 0 };
    });
  }

  private async monthRevenue(offset: number): Promise<number> {
    return this.periodRevenue(
      startOfMonth(new Date(), offset),
      startOfMonth(new Date(), offset + 1),
    );
  }

  async summary(): Promise<InsightsSummary> {
    const now = new Date();
    const ytdStart = new Date(now.getFullYear(), 0, 1);
    const ytdEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const previousYtdStart = new Date(now.getFullYear() - 1, 0, 1);
    const previousYtdEnd = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1);

    const [
      revenue,
      previousRevenue,
      activeCustomers,
      pipeline,
      won,
      lost,
      openOrders,
      lowStock,
      outstanding,
      ytdRevenue,
      ytdPreviousRevenue,
      orderStats,
      repeatGroups,
      totalCustomers,
    ] = await Promise.all([
      this.monthRevenue(0),
      this.monthRevenue(-1),
      this.prisma.customer.count({ where: { status: { in: ["active", "vip", "new"] } } }),
      this.prisma.deal.aggregate({
        where: { stage: { notIn: ["won", "lost"] } },
        _sum: { value: true },
        _count: { _all: true },
      }),
      this.prisma.deal.count({ where: { stage: "won" } }),
      this.prisma.deal.count({ where: { stage: "lost" } }),
      this.prisma.order.count({ where: { status: { in: ["pending", "confirmed", "packed"] } } }),
      this.prisma.product.count({
        where: { status: "active", stock: { lte: this.prisma.product.fields.reorderLevel } },
      }),
      this.prisma.payment.aggregate({
        where: { status: { in: ["pending", "partial", "overdue"] } },
        _sum: { amount: true },
      }),
      this.periodRevenue(ytdStart, ytdEnd),
      this.periodRevenue(previousYtdStart, previousYtdEnd),
      this.prisma.order.aggregate({
        where: { status: { not: "cancelled" } },
        _sum: { total: true },
        _avg: { total: true },
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ["customerId"],
        where: { status: { not: "cancelled" } },
        _count: true,
      }),
      this.prisma.customer.count({ where: { status: { not: "archived" } } }),
    ]);

    const conversion = won + lost === 0 ? 0 : (won / (won + lost)) * 100;
    const delta = previousRevenue === 0 ? 0 : ((revenue - previousRevenue) / previousRevenue) * 100;
    const ytdDelta = ytdPreviousRevenue === 0 ? 0 : ((ytdRevenue - ytdPreviousRevenue) / ytdPreviousRevenue) * 100;
    const repeatCustomerCount = repeatGroups.filter((group) => group._count > 1).length;
    const repeatRate = totalCustomers === 0 ? 0 : (repeatCustomerCount / totalCustomers) * 100;

    return {
      revenue,
      previousRevenue,
      revenueDelta: Number(delta.toFixed(1)),
      activeCustomers,
      pipeline: pipeline._sum.value ?? 0,
      pipelineCount: pipeline._count._all,
      conversion: Number(conversion.toFixed(1)),
      openOrders,
      lowStock,
      outstanding: outstanding._sum.amount ?? 0,
      ytdRevenue,
      ytdPreviousRevenue,
      ytdRevenueDelta: Number(ytdDelta.toFixed(1)),
      averageOrderValue: Math.round(orderStats._avg.total ?? 0),
      orderCount: orderStats._count._all,
      repeatCustomerRate: Number(repeatRate.toFixed(1)),
      repeatCustomerCount,
      liveOrderValue: orderStats._sum.total ?? 0,
      liveOrderCount: orderStats._count._all,
    };
  }

  async kpis(): Promise<Kpi[]> {
    const summary = await this.summary();
    const series = await this.revenueSeries(12);
    const spark = series.map((point) => Math.round((point.value ?? 0) / 10_000));
    return [
      {
        id: "revenue",
        label: "Net revenue",
        value: summary.revenue,
        display: `₹${(summary.revenue / 100_000).toFixed(2)}L`,
        delta: summary.revenueDelta,
        trend: summary.revenueDelta >= 0 ? "up" : "down",
        hint: `vs. ₹${(summary.previousRevenue / 100_000).toFixed(2)}L last month`,
        spark,
      },
      {
        id: "customers",
        label: "Active customers",
        value: summary.activeCustomers,
        display: summary.activeCustomers.toLocaleString("en-IN"),
        delta: 0,
        trend: "up",
        hint: "Retail, clinics and distributors",
        spark: [],
      },
      {
        id: "leads",
        label: "Open pipeline",
        value: summary.pipeline,
        display: `₹${(summary.pipeline / 100_000).toFixed(2)}L`,
        delta: 0,
        trend: "up",
        hint: `${summary.pipelineCount} active opportunities`,
        spark: [],
      },
      {
        id: "conversion",
        label: "Conversion rate",
        value: summary.conversion,
        display: `${summary.conversion}%`,
        delta: 0,
        trend: "up",
        hint: "Won share of closed deals, all time",
        spark: [],
      },
    ];
  }

  async categories(): Promise<CategorySales[]> {
    const [items, settings] = await Promise.all([
      this.prisma.orderItem.findMany({
        where: { order: { status: { not: "cancelled" } } },
        include: { product: { select: { category: true } } },
      }),
      this.prisma.productCategorySetting.findMany({ select: { id: true, label: true } }),
    ]);
    const labels = new Map(settings.map(({ id, label }) => [id, label]));

    const totals = new Map<string, { revenue: number; units: number }>();
    for (const item of items) {
      const category = isChemicalCategory(item.product.category) ? item.product.category : "legacy";
      const entry = totals.get(category) ?? { revenue: 0, units: 0 };
      entry.revenue += item.unitPrice * item.quantity;
      entry.units += item.quantity;
      totals.set(category, entry);
    }

    return Array.from(totals.entries())
      .map(([id, total]) => {
        const meta = CATEGORY_META.get(id);
        return {
          category: labels.get(id) ?? meta?.label ?? id,
          revenue: total.revenue,
          units: total.units,
          accent: meta?.accent ?? NEUTRAL_ACCENT,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }

  async regions(): Promise<RegionSales[]> {
    const orders = await this.prisma.order.findMany({
      where: { status: { not: "cancelled" } },
      select: { total: true, customer: { select: { state: true } } },
    });

    const totals = new Map<string, number>();
    for (const order of orders) {
      const region = STATE_REGION[order.customer.state] ?? "Others";
      totals.set(region, (totals.get(region) ?? 0) + order.total);
    }

    const all = [...totals.values()].reduce((sum, value) => sum + value, 0);
    return Array.from(totals.entries())
      .map(([region, revenue]) => ({
        region,
        revenue,
        share: all === 0 ? 0 : Math.round((revenue / all) * 100),
        accent: REGION_ACCENTS[region] ?? "#C9C2B2",
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }

  async salesActivity(userId: string, history = false) {
    const team = await this.users.visibleTeam(userId);
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const rows = await this.prisma.activity.findMany({
      where: {
        kind: { in: history ? salesActivityDbKinds : salesActivityDbKinds.filter((kind) => kind !== SALES_ACTIVITY_PREFIX + "note" && kind !== scheduledCallKind) },
        actorId: { in: team.map(({ id }) => id) },
        ...(history ? { createdAt: { lte: now } } : {
          OR: [
            { meetingStartsAt: null, callAt: null, createdAt: { gte: since, lte: now } },
            { meetingStartsAt: { gte: since, lte: now } },
            { callAt: { gte: since, lte: now } },
          ],
        }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const links = await this.salesRecordLinks(rows);
    return { entries: rows.map((row) => mapSalesActivity(row, links.get(row.href ?? ""))), now: now.toISOString() };
  }

  async meetings(userId: string) {
    const team = await this.users.visibleTeam(userId);
    const rows = await this.prisma.activity.findMany({
      where: { kind: meetingKind, actorId: { in: team.map(({ id }) => id) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map((row) => mapSalesActivity(row));
  }

  async commentOnMeeting(user: SessionUser, id: string, text: string) {
    const team = await this.users.visibleTeam(user.id);
    const comment = { author: user.name, text: text.trim(), createdAt: new Date().toISOString() };
    const count = await this.prisma.$executeRaw`
      UPDATE activities SET "meetingDetails" = jsonb_set(
        COALESCE("meetingDetails", '{}'::jsonb), '{comments}',
        COALESCE("meetingDetails"->'comments', '[]'::jsonb) || ${JSON.stringify([comment])}::jsonb
      )
      WHERE id = ${id} AND kind = ${meetingKind} AND "actorId" = ANY(${team.map(person => person.id)}::text[])
    `;
    if (!count) throw new NotFoundException("Meeting not found.");
    return comment;
  }

  async saveMeeting(user: SessionUser, dto: SaveMeetingDto, id?: string) {
    const { title, startsAt, durationMinutes, attendeeCount, platform, joinUrl, recordingUrl } = dto;
    const data = {
      title: title.trim(),
      meetingStartsAt: new Date(startsAt),
      meetingDetails: {
        durationMinutes,
        ...(dto.outcome ? { outcome: dto.outcome } : {}),
        ...(dto.location?.trim() ? { location: dto.location.trim() } : {}),
        ...(attendeeCount != null ? { attendeeCount } : {}),
        ...(platform?.trim() ? { platform: platform.trim() } : {}),
        ...(joinUrl ? { joinUrl } : {}),
        ...(recordingUrl ? { recordingUrl } : {}),
      },
    };
    if (id) {
      const team = await this.users.visibleTeam(user.id);
      const where = { id, kind: meetingKind, actorId: { in: team.map(({ id }) => id) } };
      const row = await this.prisma.$transaction(async tx => {
        // Lock the meeting while replacing its details so concurrent comments survive.
        const [existing] = await tx.$queryRaw<{ comments: string | null }[]>`
          SELECT "meetingDetails"->>'comments' AS comments FROM activities
          WHERE id = ${id} AND kind = ${meetingKind} AND "actorId" = ANY(${team.map(person => person.id)}::text[]) FOR UPDATE
        `;
        if (!existing) throw new NotFoundException("Meeting not found.");
        const [updated] = await tx.activity.updateManyAndReturn({ where, data: {
          ...data, detail: dto.description?.trim(),
          meetingDetails: { ...data.meetingDetails, ...(existing.comments ? { comments: JSON.parse(existing.comments) } : {}) },
        } });
        return updated;
      });
      const link = row.href ? (await this.salesRecordLinks([{ href: row.href }])).get(row.href) : undefined;
      return mapSalesActivity(row, link);
    }
    const href = dto.recordKind && dto.recordId ? `/${salesRecordPaths[dto.recordKind]}/${dto.recordId}` : null;
    const link = href ? (await this.salesRecordLinks([{ href }])).get(href) : undefined;
    if (href && !link) throw new NotFoundException("Linked record not found.");
    const row = await this.prisma.activity.create({
      data: { ...data, kind: meetingKind, detail: dto.description?.trim() ?? "", actorId: user.id, actor: user.name, href },
    });
    return mapSalesActivity(row, link);
  }

  async calls(userId: string) {
    const team = await this.users.visibleTeam(userId);
    const rows = await this.prisma.activity.findMany({
      where: { kind: { in: callKinds }, actorId: { in: team.map(({ id }) => id) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const links = await this.salesRecordLinks(rows);
    return rows.map((row) => mapSalesActivity(row, links.get(row.href ?? "")));
  }

  async saveCall(user: SessionUser, dto: SaveCallDto, id?: string) {
    const { contactName, company, contactId, direction, outcome, when, durationSeconds, recordingUrl, notes } = dto;
    const callAt = new Date(when);
    if (outcome !== "scheduled" && callAt.getTime() > Date.now()) {
      throw new BadRequestException("Choose a past or current time for a logged call.");
    }
    if (outcome === "scheduled" && !id && callAt.getTime() <= Date.now()) {
      throw new BadRequestException("Choose a future time for a scheduled call.");
    }
    const href = contactId ? `/${salesRecordPaths.contact}/${contactId}`
      : dto.companyId ? `/${salesRecordPaths.company}/${dto.companyId}` : contactId === null ? null : undefined;
    const link = href ? (await this.salesRecordLinks([{ href }])).get(href) : undefined;
    if (href && !link) throw new NotFoundException("Linked record not found.");
    const data = {
      kind: SALES_ACTIVITY_PREFIX + callKindByOutcome[outcome],
      title: contactName.trim(),
      detail: notes?.trim() ?? "",
      href,
      callAt,
      callDetails: {
        contactName: contactName.trim(),
        direction, outcome,
        ...(company?.trim() ? { company: company.trim() } : {}),
        ...(outcome !== "scheduled" && durationSeconds != null ? { durationSeconds } : {}),
        ...(outcome !== "scheduled" && recordingUrl ? { recordingUrl } : {}),
      },
    };
    if (id) {
      const team = await this.users.visibleTeam(user.id);
      const where = { id, kind: { in: callKinds }, actorId: { in: team.map(({ id }) => id) } };
      const [row] = await this.prisma.activity.updateManyAndReturn({ where, data });
      if (!row) throw new NotFoundException("Call not found.");
      const related = link ?? (row.href ? (await this.salesRecordLinks([{ href: row.href }])).get(row.href) : undefined);
      return mapSalesActivity(row, related);
    }
    const row = await this.prisma.activity.create({ data: { ...data, actorId: user.id, actor: user.name } });
    return mapSalesActivity(row, link);
  }

  private async salesRecordLinks(rows: { href: string | null }[]) {
    const ids = (kind: TaskRecordKind) => {
      const prefix = `/${salesRecordPaths[kind]}/`;
      return [...new Set(rows.flatMap(({ href }) => href?.startsWith(prefix) ? [href.slice(prefix.length)] : []))];
    };
    const leadIds = ids("lead");
    const dealIds = ids("deal");
    const companyIds = ids("company");
    const contactIds = ids("contact");
    const select = { id: true, name: true };
    const [deals, companies, contacts, leads] = await Promise.all([
      dealIds.length ? this.prisma.deal.findMany({ where: { id: { in: dealIds } }, select: { ...select, company: true, details: true } }) : [],
      companyIds.length ? this.prisma.businessAccount.findMany({ where: { id: { in: companyIds } }, select }) : [],
      contactIds.length ? this.prisma.customer.findMany({ where: { id: { in: contactIds } }, select }) : [],
      leadIds.length ? this.prisma.lead.findMany({ where: { id: { in: leadIds } }, select }) : [],
    ]);
    const results: TaskLink[] = [
      ...leads.map((lead) => ({ kind: "lead" as const, ...lead })),
      ...deals.map((deal) => ({ kind: "deal" as const, id: deal.id, name: (deal.details as { deal?: unknown } | null)?.deal ? deal.name : deal.company?.trim() || deal.name })),
      ...companies.map((company) => ({ kind: "company" as const, ...company })),
      ...contacts.map((contact) => ({ kind: "contact" as const, ...contact })),
    ];
    return new Map(results.map((record) => [`/${salesRecordPaths[record.kind]}/${record.id}`, record]));
  }

  async deleteActivity(user: SessionUser, id: string) {
    const result = await this.prisma.activity.deleteMany({
      where: { id, actorId: user.id, kind: { in: ["sales-activity:note", "sales-activity:task", meetingKind, ...callKinds] } },
    });
    if (!result.count) throw new NotFoundException("Activity not found.");
    return { id };
  }

  async editActivity(user: SessionUser, id: string, dto: EditActivityDto) {
    const email = dto.kind === "email";
    if (!email && (dto.title.length > 140 || dto.detail.length > 1000)) {
      throw new BadRequestException("Activity title or description is too long.");
    }
    const result = await this.prisma.activity.updateMany({
      where: {
        id, actorId: user.id,
        ...(email ? {
          emailTrashed: false,
          OR: [
            { kind: SALES_ACTIVITY_PREFIX + "email" },
            { kind: "crm-email", emailFolder: "inbox" },
          ],
        } : { kind: SALES_ACTIVITY_PREFIX + dto.kind }),
      },
      data: { title: dto.title.trim(), detail: dto.detail.trim() },
    });
    if (!result.count) throw new NotFoundException("Editable activity not found.");
    return { id };
  }

  async logSalesActivity(user: SessionUser, dto: LogSalesActivityDto) {
    const href = dto.recordKind && dto.recordId ? `/${salesRecordPaths[dto.recordKind]}/${dto.recordId}` : null;
    const link = href ? (await this.salesRecordLinks([{ href }])).get(href) : undefined;
    if (href && !link) throw new NotFoundException("Linked record not found.");
    const row = await this.prisma.activity.create({
      data: {
        kind: SALES_ACTIVITY_PREFIX + dto.kind,
        title: dto.title.trim(),
        detail: dto.detail?.trim() ?? "",
        actorId: user.id,
        actor: user.name,
        href,
      },
    });
    return mapSalesActivity(row, link);
  }

  async activity(limit = 10) {
    const count = Math.min(50, Math.max(1, Math.trunc(limit)));
    const batchSize = 50;
    const activities: ReturnType<typeof mapActivity>[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;

    while (activities.length < count) {
      const rows = await this.prisma.activity.findMany({
        where: { kind: { notIn: [...salesActivityDbKinds, "crm-email"] } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: batchSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });

      for (const activity of await this.resolveActivityLinks(rows)) {
        const isOrderCreation = activity.kind === "order" && /^Order UH-\d{4}-\d{3,} created$/.test(activity.title);
        const key = isOrderCreation
          ? activity.title
          : JSON.stringify([activity.kind, activity.href, activity.title, activity.detail]);
        if (seen.has(key)) continue;
        seen.add(key);
        activities.push(activity);
        if (activities.length === count) return activities;
      }

      if (rows.length < batchSize) break;
      cursor = rows[rows.length - 1].id;
    }

    return activities;
  }

  private async resolveActivityLinks(rows: Activity[]) {
    const numbers = rows.map((row) => {
      if (row.kind !== "order" && row.kind !== "payment") return undefined;
      if (row.href?.startsWith("/orders/")) return undefined;
      return /\bUH-\d{4}-\d{3,}\b/.exec(`${row.title} ${row.detail}`)?.[0];
    });
    const orderNumbers = numbers.filter((number): number is string => number !== undefined);
    const orderIds = rows.flatMap((row) => /^\/orders\/([^/?#]+)$/.exec(row.href ?? "")?.[1] ?? []);
    const customerIds = rows.flatMap((row) => /^\/customers\/([^/?#]+)$/.exec(row.href ?? "")?.[1] ?? []);
    const [orders, customers] = await Promise.all([
      orderNumbers.length || orderIds.length
        ? this.prisma.order.findMany({
          where: { OR: [{ number: { in: orderNumbers } }, { id: { in: orderIds } }] },
          select: { id: true, number: true },
        })
        : [],
      customerIds.length
        ? this.prisma.customer.findMany({ where: { id: { in: customerIds } }, select: { id: true } })
        : [],
    ]);
    const idsByNumber = new Map(orders.map((order) => [order.number, order.id]));
    const orderLinks = new Set(orders.map((order) => `/orders/${order.id}`));
    const customerLinks = new Set(customers.map((customer) => `/customers/${customer.id}`));

    return rows.flatMap((row, index) => {
      const href = row.href ?? "";
      if (href.startsWith("/orders/")) return orderLinks.has(href) ? [mapActivity(row)] : [];
      if (row.kind === "order" || row.kind === "payment") {
        const orderId = idsByNumber.get(numbers[index] ?? "");
        return orderId ? [mapActivity({ ...row, href: `/orders/${orderId}` })] : [];
      }
      if (href.startsWith("/customers/") && !customerLinks.has(href)) return mapActivity({ ...row, href: "/customers" });
      return mapActivity(row);
    });
  }

  private async rankSalesReps(team: User[], userId: string, now: Date): Promise<SalesRepPerformance[]> {
    const viewer = team.find((member) => member.id === userId);
    const reps = hasAdminAccess(viewer?.role)
      ? team.filter((member) => member.role === "sales")
      : [];
    if (!reps.length) return [];

    const groups = await this.prisma.lead.groupBy({
      by: ["ownerId"],
      where: {
        ownerId: { in: reps.map((rep) => rep.id) },
        createdAt: { gte: startOfMonth(now), lte: now },
      },
      _count: { _all: true },
    });

    const counts = new Map(groups.map((group) => [group.ownerId, group._count._all]));
    return reps.map((rep) => ({
      id: rep.id,
      name: rep.name,
      initials: rep.initials,
      avatarColor: rep.avatarColor,
      leadCount: counts.get(rep.id) ?? 0,
    })).sort((first, second) =>
      second.leadCount - first.leadCount || first.name.localeCompare(second.name),
    );
  }

  async dashboard(userId: string) {
    const now = new Date();
    const [
      summary,
      kpis,
      revenue,
      weeklyRevenue,
      categories,
      regions,
      activity,
      charts,
      team,
      recentOrders,
      lowStock,
      topProducts,
      pipeline,
    ] = await Promise.all([
      this.summary(),
      this.kpis(),
      this.revenueSeries(12),
      this.dailyRevenue(now),
      this.categories(),
      this.regions(),
      this.activity(6),
      this.charts(),
      this.users.visibleTeam(userId),
      this.prisma.order.findMany({
        include: { customer: true, items: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      this.prisma.product.findMany({
        where: { status: "active", stock: { lte: this.prisma.product.fields.reorderLevel } },
        orderBy: { stock: "asc" },
        take: 5,
      }),
      this.prisma.product.findMany({
        where: { status: { not: "archived" } },
        orderBy: { soldThisMonth: "desc" },
        take: 5,
      }),
      this.prisma.deal.groupBy({
        by: ["stage"],
        where: { stage: { notIn: ["won", "lost"] } },
        _count: { _all: true },
        _sum: { value: true },
      }),
    ]);

    return {
      summary,
      kpis,
      revenue,
      categories,
      regions,
      activity,
      ...charts,
      weeklyRevenue,
      team,
      now: now.toISOString(),
      topSalesReps: await this.rankSalesReps(team, userId, now),
      recentOrders: recentOrders.map(mapOrder),
      lowStock: lowStock.map(mapProduct),
      topProducts: topProducts.map(mapProduct),
      pipeline: pipeline.map((group) => ({
        stage: group.stage,
        count: group._count._all,
        value: group._sum.value ?? 0,
      })),
    };
  }
}
