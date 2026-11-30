import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { OrderStatus } from "@herbal/types";
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  FadeIn,
  Pill,
  PressableScale,
  Screen,
  SearchField,
} from "@/components/ui";
import { compactInr, inr, shortDate, titleCase } from "@/format";
import { colors, fonts, radius } from "@/theme";
import { useApp } from "@/store";

const filters: Array<{ id: "all" | OrderStatus; label: string }> = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "packed", label: "Packed" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
];

const journey: OrderStatus[] = ["pending", "confirmed", "packed", "shipped", "delivered"];

export default function OrdersScreen() {
  const router = useRouter();
  const { orders } = useApp();
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus = filter === "all" || order.status === filter;
      const matchesSearch =
        query.length === 0 ||
        order.number.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.city.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [orders, filter, search]);

  const open = orders.filter((order) => !["delivered", "cancelled"].includes(order.status));
  const openValue = open.reduce((sum, order) => sum + order.total, 0);
  const awaitingPayment = orders.filter((order) =>
    ["pending", "partial", "overdue"].includes(order.paymentStatus),
  );

  return (
    <Screen
      eyebrow="Commerce"
      title="Orders"
      subtitle="From the first confirmation to the final doorstep — every parcel accounted for."
      rightIcon="receipt-outline"
      onRightPress={() => router.push("/inventory")}
    >
      <FadeIn index={0}>
        <Card tone="forest" style={styles.summary}>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryEyebrow}>In fulfilment</Text>
            <Text style={styles.summaryValue}>{inr(openValue)}</Text>
            <Text style={styles.summaryHint}>
              {open.length} open orders · {awaitingPayment.length} awaiting payment
            </Text>
          </View>
          <View style={styles.summaryBadge}>
            <Ionicons name="leaf-outline" size={22} color={colors.goldSoft} />
          </View>
        </Card>
      </FadeIn>

      <FadeIn index={1} style={{ gap: 12 }}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Order number, customer, city" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        >
          {filters.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              active={filter === item.id}
              onPress={() => setFilter(item.id)}
            />
          ))}
        </ScrollView>
      </FadeIn>

      <View style={{ gap: 10 }}>
        {filtered.map((order, index) => {
          const step = journey.indexOf(order.status);
          return (
            <FadeIn key={order.id} index={index + 2}>
              <PressableScale
                accessibilityLabel={`Open order ${order.number}`}
                onPress={() => {
                  void Haptics.selectionAsync();
                  router.push(`/order/${order.id}`);
                }}
              >
                <Card style={styles.order}>
                  <View style={styles.orderTop}>
                    <Avatar initials={order.customerInitials} size={42} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.customer}>
                        {order.customerName}
                      </Text>
                      <Text style={styles.meta}>
                        {order.number} · {order.city} · {order.items.length} lines
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 5 }}>
                      <Text style={styles.total}>{inr(order.total)}</Text>
                      <Pill label={order.status} tone={order.status} />
                    </View>
                  </View>

                  <View style={styles.progressRow}>
                    {journey.map((status, index2) => (
                      <View key={status} style={styles.step}>
                        <View
                          style={[
                            styles.dot,
                            index2 <= step && order.status !== "cancelled" && styles.dotActive,
                          ]}
                        />
                        <Text
                          style={[
                            styles.stepLabel,
                            index2 <= step && order.status !== "cancelled" && styles.stepLabelActive,
                          ]}
                        >
                          {titleCase(status).slice(0, 4)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.orderFoot}>
                    <View style={styles.footItem}>
                      <Ionicons name="calendar-outline" size={13} color={colors.inkFaint} />
                      <Text style={styles.footText}>
                        {order.status === "delivered" ? "Delivered" : "Expected"}{" "}
                        {shortDate(order.expectedAt)}
                      </Text>
                    </View>
                    <Pill label={order.paymentStatus} tone={order.paymentStatus} />
                  </View>
                </Card>
              </PressableScale>
            </FadeIn>
          );
        })}
        {filtered.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="No orders here"
            detail="Nothing matches this filter right now. Try All to see the full ledger."
          />
        ) : null}
      </View>

      <FadeIn index={8}>
        <Card tone="sand" style={styles.note}>
          <Ionicons name="information-circle-outline" size={18} color={colors.emerald} />
          <Text style={styles.noteText}>
            Tap any order to move it through the journey, record payment or call the customer.
          </Text>
        </Card>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", alignItems: "center", padding: 20 },
  summaryEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: "rgba(255,253,247,0.6)",
  },
  summaryValue: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.card,
    marginTop: 5,
    letterSpacing: -0.6,
  },
  summaryHint: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    color: "rgba(255,253,247,0.66)",
    marginTop: 3,
  },
  summaryBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(244,228,194,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  order: { padding: 15, gap: 12 },
  orderTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  customer: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  meta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 3 },
  total: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  progressRow: { flexDirection: "row", justifyContent: "space-between" },
  step: { alignItems: "center", gap: 4, flex: 1 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.paperDeep },
  dotActive: { backgroundColor: colors.emerald },
  stepLabel: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    color: colors.inkFaint,
    letterSpacing: 0.2,
  },
  stepLabelActive: { color: colors.emerald, fontFamily: fonts.bold },
  orderFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
  },
  footItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  footText: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.inkSoft },
  note: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  noteText: { flex: 1, fontFamily: fonts.body, fontSize: 11.5, lineHeight: 17, color: colors.inkSoft },
});
