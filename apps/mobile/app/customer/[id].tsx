import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Avatar,
  Card,
  EmptyState,
  FadeIn,
  Pill,
  PressableScale,
  ProgressBar,
  SectionHeading,
} from "@/components/ui";
import { compactInr, inr, longDate, shortDate, titleCase } from "@/format";
import { colors, fonts, radius } from "@/theme";
import { useApp } from "@/store";

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { customers, orders } = useApp();
  const customer = customers.find((item) => item.id === id);
  const customerOrders = orders.filter((order) => order.customerId === id);

  if (!customer) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: 20 }}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={20} color={colors.forest} />
          </Pressable>
          <EmptyState
            title="Customer not found"
            detail="This relationship may have moved. Head back to the customer list."
          />
        </View>
      </SafeAreaView>
    );
  }

  const avg = customer.ordersCount > 0 ? Math.round(customer.lifetimeValue / customer.ordersCount) : 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={20} color={colors.forest} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>Customer</Text>
            <Text style={styles.headerTitle}>The relationship</Text>
          </View>
        </View>

        <FadeIn index={0}>
          <Card tone="forest" style={styles.hero}>
            <View style={styles.heroTop}>
              <Avatar initials={customer.initials} accent={customer.accent} size={56} light />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{customer.name}</Text>
                <Text style={styles.company}>
                  {customer.company ?? titleCase(customer.type)} · {customer.city}
                </Text>
              </View>
              <Pill label={customer.status} tone={customer.status} />
            </View>

            <View style={styles.contactRow}>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  router.push("/(tabs)/orders");
                }}
                style={styles.contact}
              >
                <Ionicons name="receipt-outline" size={16} color={colors.goldSoft} />
                <Text style={styles.contactText}>View orders</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  void Linking.openURL(`tel:${customer.phone.replace(/\s/g, "")}`);
                }}
                style={styles.contact}
              >
                <Ionicons name="call-outline" size={16} color={colors.goldSoft} />
                <Text style={styles.contactText}>Call</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  void Linking.openURL(`mailto:${customer.email}`);
                }}
                style={styles.contact}
              >
                <Ionicons name="mail-outline" size={16} color={colors.goldSoft} />
                <Text style={styles.contactText}>Email</Text>
              </Pressable>
            </View>
          </Card>
        </FadeIn>

        <FadeIn index={1} style={styles.stats}>
          <Stat label="Lifetime value" value={compactInr(customer.lifetimeValue)} />
          <Stat label="Avg. order" value={compactInr(avg)} />
          <Stat label="Orders" value={`${customer.ordersCount}`} />
        </FadeIn>

        <FadeIn index={2}>
          <SectionHeading title="The details" />
          <Card style={{ marginTop: 10, gap: 13 }}>
            <Detail icon="call-outline" label="Phone" value={customer.phone} />
            <Detail icon="mail-outline" label="Email" value={customer.email} />
            <Detail
              icon="location-outline"
              label="Address"
              value={`${customer.address.line1}, ${customer.address.city} ${customer.address.postalCode}`}
            />
            <Detail icon="person-outline" label="Type" value={titleCase(customer.type)} />
            <Detail
              icon="time-outline"
              label="Customer since"
              value={longDate(customer.createdAt)}
              last
            />
          </Card>
        </FadeIn>

        <FadeIn index={3}>
          <SectionHeading title="Rhythm" />
          <Card style={{ marginTop: 10, gap: 9 }}>
            <View style={styles.rhythmRow}>
              <Text style={styles.rhythmLabel}>Reorder comfort</Text>
              <Text style={styles.rhythmValue}>
                {customer.lastOrderAt ? `Last order ${shortDate(customer.lastOrderAt)}` : "No orders yet"}
              </Text>
            </View>
            <ProgressBar
              value={Math.min(customer.ordersCount, 40)}
              max={40}
              color={customer.status === "at-risk" ? colors.clay : colors.emerald}
            />
            <Text style={styles.rhythmHint}>
              {customer.status === "at-risk"
                ? "Order frequency has dipped — a gentle check-in could help."
                : "A steady, healthy cadence of reorders."}
            </Text>
          </Card>
        </FadeIn>

        {customer.notes ? (
          <FadeIn index={4}>
            <SectionHeading title="A note" />
            <Card tone="sand" style={{ marginTop: 10 }}>
              <Text style={styles.note}>{customer.notes}</Text>
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn index={5}>
          <SectionHeading
            title="Recent orders"
            action={customerOrders.length > 0 ? "All orders" : undefined}
            onAction={() => router.push("/(tabs)/orders")}
          />
          <View style={{ gap: 10, marginTop: 10 }}>
            {customerOrders.map((order) => (
              <PressableScale key={order.id} onPress={() => router.push(`/order/${order.id}`)}>
                <Card style={styles.order}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderNumber}>{order.number}</Text>
                    <Text style={styles.orderMeta}>
                      {order.items.length} lines · {shortDate(order.createdAt)}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text style={styles.orderTotal}>{inr(order.total)}</Text>
                    <Pill label={order.status} tone={order.status} />
                  </View>
                </Card>
              </PressableScale>
            ))}
            {customerOrders.length === 0 ? (
              <EmptyState title="No orders yet" detail="The first order is still waiting to be written." />
            ) : null}
          </View>
        </FadeIn>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Detail({
  icon,
  label,
  value,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.detail, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={15} color={colors.emerald} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: 20, paddingBottom: 60, gap: 18 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.emerald,
  },
  headerTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.forest, marginTop: 2 },
  hero: { padding: 20, gap: 16 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.card, letterSpacing: -0.4 },
  company: { fontFamily: fonts.body, fontSize: 11, color: "rgba(255,253,247,0.62)", marginTop: 3 },
  contactRow: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,253,247,0.13)",
    paddingTop: 14,
  },
  contact: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "rgba(244,228,194,0.14)",
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  contactText: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.goldSoft },
  stats: { flexDirection: "row", gap: 9 },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 3,
  },
  statLabel: {
    fontFamily: fonts.semibold,
    fontSize: 8.5,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  statValue: { fontFamily: fonts.display, fontSize: 19, color: colors.forest },
  detail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 12,
  },
  detailIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  detailLabel: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  detailValue: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink, marginTop: 2 },
  rhythmRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rhythmLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
  rhythmValue: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft },
  rhythmHint: { fontFamily: fonts.body, fontSize: 10.5, lineHeight: 16, color: colors.inkSoft },
  note: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 20, color: colors.inkSoft },
  order: { flexDirection: "row", alignItems: "center", padding: 14 },
  orderNumber: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.forest },
  orderMeta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 2 },
  orderTotal: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.forest },
});
