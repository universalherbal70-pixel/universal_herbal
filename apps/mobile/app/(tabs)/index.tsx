import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { OrderStatus } from "@herbal/types";
import { RevenueBars, Sparkline } from "@/components/charts";
import {
  Avatar,
  Card,
  FadeIn,
  Pill,
  PressableScale,
  ProgressBar,
  Screen,
  SectionHeading,
} from "@/components/ui";
import { compactInr, inr, shortDate, titleCase } from "@/format";
import { colors, fonts, radius } from "@/theme";
import { useApp } from "@/store";

const journey: OrderStatus[] = ["pending", "confirmed", "packed", "shipped", "delivered"];

export default function TodayScreen() {
  const router = useRouter();
  const { orders, products, leads, customers, dashboard, charts } = useApp();
  const [range, setRange] = useState<"week" | "month">("month");

  const stages = ["new", "contacted", "qualified", "proposal", "negotiation"] as const;

  const summary = dashboard?.summary ?? null;
  const kpiFor = (id: string) => dashboard?.kpis.find((kpi) => kpi.id === id);
  const revenueSeries = dashboard?.revenue ?? [];
  const weeklySeries =
    dashboard?.weeklyRevenue?.length ? dashboard.weeklyRevenue : charts.weeklyRevenue;
  const growthSeries =
    dashboard?.customerGrowth?.length ? dashboard.customerGrowth : charts.customerGrowth;
  const sparkSeries = revenueSeries.length ? revenueSeries : growthSeries;
  const latestPoint = revenueSeries[revenueSeries.length - 1];
  const latestRevenue = latestPoint?.value ?? summary?.revenue ?? 0;
  const weekTotal = weeklySeries.reduce((sum, point) => sum + point.value, 0);
  const revenueDelta = summary?.revenueDelta ?? kpiFor("revenue")?.delta ?? 0;
  const deltaLabel =
    summary || revenueSeries.length ? `${revenueDelta >= 0 ? "+" : ""}${revenueDelta}%` : "—";
  const conversion = summary?.conversion ?? kpiFor("conversion")?.value;
  const conversionLabel = typeof conversion === "number" ? `${conversion}%` : "—";

  const openOrders = orders.filter((order) => !["delivered", "cancelled"].includes(order.status));
  const openLeads = leads.filter((lead) => !["won", "lost"].includes(lead.stage));
  const pipeline = openLeads.reduce((sum, lead) => sum + lead.value, 0);
  const lowStock = products.filter((product) => product.stock <= product.reorderLevel);
  const activeCustomers = customers.filter((customer) => customer.status !== "inactive").length;
  const recentOrders = dashboard?.recentOrders?.length ? dashboard.recentOrders : orders.slice(0, 3);
  const lowStockItems = dashboard?.lowStock?.length ? dashboard.lowStock : lowStock;

  const todayLabel = dashboard?.now
    ? new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date(dashboard.now))
    : "Today";

  const pipelineRows = dashboard?.pipeline?.length
    ? stages.map((stage) => {
        const row = dashboard.pipeline.find((item) => item.stage === stage);
        return { stage, count: row?.count ?? 0, value: row?.value ?? 0 };
      })
    : stages.map((stage) => {
        const items = openLeads.filter((lead) => lead.stage === stage);
        return {
          stage,
          count: items.length,
          value: items.reduce((sum, lead) => sum + lead.value, 0),
        };
      });

  const chartData = range === "month" ? revenueSeries : weeklySeries;
  const chartHint =
    range === "month"
      ? revenueSeries.length
        ? `${latestPoint?.label ?? "Latest"} to date`
        : "No revenue data yet"
      : weeklySeries.length
        ? "Monday to Sunday"
        : "No weekly data yet";

  return (
    <Screen
      eyebrow={todayLabel}
      title="Today"
      subtitle="A calm view of the whole herb business — orders, people and the pantry."
      headerRight={
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            router.push("/notifications");
          }}
          style={styles.bell}
        >
          <Ionicons name="notifications-outline" size={20} color={colors.forest} />
          {lowStockItems.length > 0 ? <View style={styles.bellDot} /> : null}
        </Pressable>
      }
    >
      <FadeIn index={0}>
        <PressableScale onPress={() => router.push("/orders")}>
          <Card tone="forest" style={styles.hero}>
            <View style={styles.heroTop}>
              <View>
                <Text style={styles.heroEyebrow}>
                  {latestPoint?.label ? `Net revenue · ${latestPoint.label}` : "Net revenue"}
                </Text>
                <Text style={styles.heroAmount}>{compactInr(latestRevenue)}</Text>
              </View>
              <View style={styles.delta}>
                <Ionicons
                  name={revenueDelta >= 0 ? "trending-up" : "trending-down"}
                  size={13}
                  color={colors.forest}
                />
                <Text style={styles.deltaText}>{deltaLabel}</Text>
              </View>
            </View>

            <View style={styles.heroChart}>
              <Sparkline
                values={sparkSeries.map((point) => point.value)}
                width={220}
                height={54}
                color={colors.goldSoft}
                fill="rgba(244,228,194,0.14)"
              />
            </View>

            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>This week</Text>
                <Text style={styles.heroStatValue}>{compactInr(weekTotal)}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Open orders</Text>
                <Text style={styles.heroStatValue}>
                  {summary?.openOrders ?? openOrders.length}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Customers</Text>
                <Text style={styles.heroStatValue}>
                  {summary?.activeCustomers ?? activeCustomers}
                </Text>
              </View>
            </View>
          </Card>
        </PressableScale>
      </FadeIn>

      <FadeIn index={1} style={styles.grid}>
        <Metric
          icon="receipt-outline"
          label="To fulfil"
          value={`${summary?.openOrders ?? openOrders.length} orders`}
          hint={`${orders.filter((order) => order.status === "pending").length} awaiting confirmation`}
          accent={colors.emerald}
        />
        <Metric
          icon="sparkles-outline"
          label="Open pipeline"
          value={compactInr(summary?.pipeline ?? pipeline)}
          hint={`${summary?.pipelineCount ?? openLeads.length} live opportunities`}
          accent={colors.gold}
        />
        <Metric
          icon="trending-up-outline"
          label="Conversion"
          value={conversionLabel}
          hint={kpiFor("conversion")?.hint ?? "Qualified → won, all time"}
          accent={colors.violet}
        />
        <Metric
          icon="alert-circle-outline"
          label="Needs a top-up"
          value={`${summary?.lowStock ?? lowStock.length} SKUs`}
          hint="At or below reorder level"
          accent={colors.clay}
        />
      </FadeIn>

      <FadeIn index={2}>
        <SectionHeading
          title="Revenue rhythm"
          action={range === "month" ? "Last 6 months" : "This week"}
          onAction={() => setRange((value) => (value === "month" ? "week" : "month"))}
        />
        <Card style={{ marginTop: 10 }}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={styles.chartValue}>{compactInr(range === "month" ? latestRevenue : weekTotal)}</Text>
              <Text style={styles.chartHint}>{chartHint}</Text>
            </View>
            <View style={styles.segmented}>
              {(["week", "month"] as const).map((value) => (
                <Pressable
                  key={value}
                  onPress={() => setRange(value)}
                  style={[styles.segment, range === value && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, range === value && styles.segmentTextActive]}>
                    {value === "week" ? "Week" : "Month"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={{ marginTop: 16 }}>
            {chartData.length ? (
              <RevenueBars data={chartData} />
            ) : (
              <Text style={styles.allGood}>No chart data yet.</Text>
            )}
          </View>
        </Card>
      </FadeIn>

      <FadeIn index={3}>
        <SectionHeading title="Pipeline" action="View leads" onAction={() => router.push("/leads")} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stageRow}
        >
          {pipelineRows.map(({ stage, count, value }) => (
            <PressableScale
              key={stage}
              accessibilityLabel={`Open ${stage} leads`}
              onPress={() => router.push("/leads")}
            >
              <View style={styles.stageCard}>
                <Text style={styles.stageLabel}>{titleCase(stage)}</Text>
                <Text style={styles.stageValue}>{count}</Text>
                <Text style={styles.stageMoney}>{compactInr(value)}</Text>
                <View style={styles.stageBar}>
                  <View
                    style={[
                      styles.stageBarFill,
                      {
                        width: `${Math.min(100, (value / (pipeline || 1)) * 100)}%`,
                        backgroundColor: colors.emerald,
                      },
                    ]}
                  />
                </View>
              </View>
            </PressableScale>
          ))}
        </ScrollView>
      </FadeIn>

      <FadeIn index={4}>
        <SectionHeading title="Recent orders" action="All orders" onAction={() => router.push("/orders")} />
        <View style={{ gap: 10, marginTop: 10 }}>
          {recentOrders.map((order) => {
            const index = journey.indexOf(order.status);
            return (
              <PressableScale
                key={order.id}
                accessibilityLabel={`Open order ${order.number}`}
                onPress={() => {
                  void Haptics.selectionAsync();
                  router.push(`/order/${order.id}`);
                }}
              >
                <Card style={styles.orderCard}>
                  <Avatar initials={order.customerInitials} size={42} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.orderTop}>
                      <Text numberOfLines={1} style={styles.orderName}>
                        {order.customerName}
                      </Text>
                      <Text style={styles.orderAmount}>{inr(order.total)}</Text>
                    </View>
                    <View style={styles.orderMeta}>
                      <Text style={styles.orderNumber}>{order.number}</Text>
                      <Text style={styles.orderDot}>·</Text>
                      <Text style={styles.orderDate}>{shortDate(order.createdAt)}</Text>
                      <Pill label={order.status} tone={order.status} />
                    </View>
                    <View style={styles.journey}>
                      {journey.map((step, stepIndex) => (
                        <View
                          key={step}
                          style={[
                            styles.journeyDot,
                            stepIndex <= index && styles.journeyDotActive,
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                </Card>
              </PressableScale>
            );
          })}
        </View>
      </FadeIn>

      <FadeIn index={5}>
        <SectionHeading title="Pantry watch" action="Inventory" onAction={() => router.push("/inventory")} />
        <Card style={{ marginTop: 10, gap: 14 }}>
          {lowStockItems.slice(0, 3).map((product) => (
            <View key={product.id} style={styles.stockRow}>
              <View style={[styles.stockDot, { backgroundColor: product.accent[0] }]} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.stockTop}>
                  <Text numberOfLines={1} style={styles.stockName}>
                    {product.name}
                  </Text>
                  <Text style={styles.stockCount}>
                    {product.stock} / {product.reorderLevel}
                  </Text>
                </View>
                <ProgressBar
                  value={product.stock}
                  max={product.reorderLevel * 2}
                  color={product.stock === 0 ? colors.rose : colors.gold}
                  height={6}
                />
              </View>
            </View>
          ))}
          {lowStockItems.length === 0 ? (
            <Text style={styles.allGood}>No low-stock items right now.</Text>
          ) : null}
        </Card>
      </FadeIn>
    </Screen>
  );
}

function Metric({
  icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  hint: string;
  accent: string;
}) {
  return (
    <View style={styles.metric}>
      <View style={[styles.metricIcon, { backgroundColor: `${accent}18` }]}>
        <Ionicons name={icon} size={17} color={accent} />
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricHint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
  },
  bellDot: {
    position: "absolute",
    top: 11,
    right: 13,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.clay,
    borderWidth: 1.5,
    borderColor: colors.card,
  },
  hero: { padding: 20, gap: 10 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  heroEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: "rgba(255,253,247,0.62)",
  },
  heroAmount: {
    fontFamily: fonts.display,
    fontSize: 38,
    color: colors.card,
    marginTop: 6,
    letterSpacing: -0.8,
  },
  delta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  deltaText: { fontFamily: fonts.bold, fontSize: 10.5, color: colors.forest },
  heroChart: { marginTop: 4, alignItems: "flex-start" },
  heroStats: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,253,247,0.13)",
    paddingTop: 14,
    marginTop: 6,
  },
  heroStat: { flex: 1, gap: 3 },
  heroStatLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: "rgba(255,253,247,0.55)",
    letterSpacing: 0.3,
  },
  heroStatValue: { fontFamily: fonts.bold, fontSize: 15, color: colors.card },
  divider: { width: 1, height: 28, backgroundColor: "rgba(255,253,247,0.14)", marginHorizontal: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 2 },
  metric: {
    width: "48.4%",
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 5,
  },
  metricIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 3,
  },
  metricLabel: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 0.9,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  metricValue: { fontFamily: fonts.display, fontSize: 22, color: colors.forest, letterSpacing: -0.4 },
  metricHint: { fontFamily: fonts.body, fontSize: 10.5, lineHeight: 15, color: colors.inkSoft },
  chartHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  chartValue: { fontFamily: fonts.display, fontSize: 26, color: colors.forest, letterSpacing: -0.4 },
  chartHint: { fontFamily: fonts.body, fontSize: 11, color: colors.inkSoft, marginTop: 2 },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.paperDeep,
    borderRadius: radius.pill,
    padding: 3,
  },
  segment: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.pill },
  segmentActive: { backgroundColor: colors.forest },
  segmentText: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.inkSoft },
  segmentTextActive: { color: colors.card },
  stageRow: { gap: 10, paddingTop: 10, paddingRight: 8 },
  stageCard: {
    width: 104,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 3,
  },
  stageLabel: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  stageValue: { fontFamily: fonts.display, fontSize: 24, color: colors.forest },
  stageMoney: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.inkSoft },
  stageBar: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.paperDeep,
    marginTop: 5,
    overflow: "hidden",
  },
  stageBarFill: { height: 5, borderRadius: 3 },
  orderCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  orderTop: { flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" },
  orderName: { flex: 1, fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  orderAmount: { fontFamily: fonts.bold, fontSize: 13, color: colors.forest },
  orderMeta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  orderNumber: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.inkSoft },
  orderDot: { fontSize: 10, color: colors.inkFaint },
  orderDate: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkFaint, flex: 1 },
  journey: { flexDirection: "row", gap: 4, marginTop: 8 },
  journeyDot: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.paperDeep,
  },
  journeyDotActive: { backgroundColor: colors.emerald },
  stockRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  stockDot: { width: 9, height: 9, borderRadius: 5 },
  stockTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  stockName: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, color: colors.ink },
  stockCount: { fontFamily: fonts.bold, fontSize: 11, color: colors.clay },
  allGood: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.inkSoft,
    textAlign: "center",
    paddingVertical: 6,
  },
});
