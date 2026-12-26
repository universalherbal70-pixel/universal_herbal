import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { OrderStatus } from "@herbal/types";
import {
  Avatar,
  Card,
  EmptyState,
  FadeIn,
  Pill,
  PressableScale,
  SectionHeading,
} from "@/components/ui";
import { errorMessage } from "@/api";
import { inr, nextOrderStatus, shortDate, titleCase } from "@/format";
import { colors, fonts, radius, shadow } from "@/theme";
import { useApp } from "@/store";

const journey: Array<{ status: OrderStatus; title: string; detail: string }> = [
  { status: "pending", title: "Order placed", detail: "Written into the ledger" },
  { status: "confirmed", title: "Confirmed", detail: "Payment and stock checked" },
  { status: "packed", title: "Packed", detail: "Ready for courier assignment" },
  { status: "shipped", title: "On the way", detail: "Handed to the courier" },
  { status: "delivered", title: "Delivered", detail: "Safely in their hands" },
];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, orders, customers, advanceOrder, markOrderPaid } = useApp();
  const order = orders.find((item) => item.id === id);
  const [courier, setCourier] = useState("");
  const [flash, setFlash] = useState("");
  const customer = order ? customers.find((item) => item.id === order.customerId) : undefined;

  if (!order) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: 20 }}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={20} color={colors.forest} />
          </Pressable>
          <EmptyState title="Order not found" detail="This order may have been moved. Head back to the ledger." />
        </View>
      </SafeAreaView>
    );
  }

  const stepIndex = journey.findIndex((item) => item.status === order.status);
  const next = nextOrderStatus[order.status];
  const canPay = !["paid", "refunded"].includes(order.paymentStatus);

  const move = async () => {
    if (!next) return;
    try {
      const updated = await advanceOrder(order.id, courier.trim() || order.courierPartner || undefined);
      if (!updated) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setFlash(`Order moved to ${titleCase(updated.status)}.`);
    } catch (reason) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setFlash(errorMessage(reason));
    }
  };

  const pay = async () => {
    try {
      const paid = await markOrderPaid(order.id);
      if (!paid) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setFlash(`Payment recorded · ${paid.status}.`);
    } catch (reason) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setFlash(errorMessage(reason));
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={20} color={colors.forest} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>Order</Text>
            <Text style={styles.headerTitle}>{order.number}</Text>
          </View>
          <Pill label={order.status} tone={order.status} />
        </View>

        {flash ? (
          <FadeIn index={0}>
            <View style={styles.toast}>
              <Ionicons name="checkmark-circle-outline" size={16} color={colors.emerald} />
              <Text style={styles.toastText}>{flash}</Text>
            </View>
          </FadeIn>
        ) : null}

        <FadeIn index={1}>
          <PressableScale onPress={() => router.push(`/customer/${order.customerId}`)}>
            <Card style={styles.customer}>
              <Avatar initials={order.customerInitials} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={styles.customerName}>{order.customerName}</Text>
                <Text style={styles.customerMeta}>
                  {order.city} · {order.items.length} lines · {shortDate(order.createdAt)}
                </Text>
              </View>
              <View style={styles.call}>
                <Ionicons name="call-outline" size={16} color={colors.forest} />
              </View>
            </Card>
          </PressableScale>
        </FadeIn>

        {order.status === "cancelled" ? (
          <FadeIn index={2}>
            <Card style={[styles.cancelled, { borderColor: "#E8C4BE" }]}>
              <Ionicons name="close-circle-outline" size={20} color={colors.rose} />
              <Text style={styles.cancelledText}>
                This order was cancelled. Stock has been returned and the payment is marked{" "}
                {order.paymentStatus}.
              </Text>
            </Card>
          </FadeIn>
        ) : (
          <FadeIn index={2}>
            <SectionHeading title="The journey" />
            <Card style={{ marginTop: 10, gap: 0 }}>
              {journey.map((item, index) => {
                const done = index <= stepIndex;
                const current = index === stepIndex;
                return (
                  <View key={item.status} style={styles.step}>
                    <View style={styles.stepRail}>
                      <View
                        style={[
                          styles.stepDot,
                          done && styles.stepDotDone,
                          current && styles.stepDotCurrent,
                        ]}
                      >
                        {done ? (
                          <Ionicons
                            name={current ? "ellipse" : "checkmark"}
                            size={current ? 8 : 11}
                            color={colors.card}
                          />
                        ) : null}
                      </View>
                      {index < journey.length - 1 ? (
                        <View style={[styles.stepLine, index < stepIndex && styles.stepLineDone]} />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: index === journey.length - 1 ? 0 : 18 }}>
                      <View style={styles.stepTitleRow}>
                        <Text style={[styles.stepTitle, done && styles.stepTitleDone]}>
                          {item.title}
                        </Text>
                        {current ? <Text style={styles.stepNow}>Now</Text> : null}
                      </View>
                      <Text style={styles.stepDetail}>{item.detail}</Text>
                    </View>
                  </View>
                );
              })}
            </Card>
          </FadeIn>
        )}

        <FadeIn index={3}>
          <SectionHeading title="The basket" />
          <Card style={{ marginTop: 10, gap: 13 }}>
            {order.items.map((item) => (
              <View key={item.productId} style={styles.item}>
                <View style={[styles.itemSwatch, { backgroundColor: item.accent[0] }]}>
                  <Ionicons name="leaf-outline" size={16} color={colors.card} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemMeta}>
                    {item.sku} · {item.quantity} × {inr(item.unitPrice)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>{inr(item.unitPrice * item.quantity)}</Text>
              </View>
            ))}

            <View style={styles.totals}>
              <Total label="Subtotal" value={inr(order.subtotal)} />
              <Total label="GST (5%)" value={inr(order.tax)} />
              <Total label="Shipping" value={order.shipping === 0 ? "Free" : inr(order.shipping)} />
              <View style={styles.grand}>
                <Text style={styles.grandLabel}>Total</Text>
                <Text style={styles.grandValue}>{inr(order.total)}</Text>
              </View>
            </View>
          </Card>
        </FadeIn>

        <FadeIn index={4}>
          <SectionHeading title="Payment" />
          <Card style={{ marginTop: 10, gap: 14 }}>
            <View style={styles.payTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.payLabel}>Method</Text>
                <Text style={styles.payMethod}>{titleCase(order.paymentMethod)}</Text>
              </View>
              <Pill label={order.paymentStatus} tone={order.paymentStatus} />
            </View>
            {canPay ? (
              <Pressable
                onPress={() => void pay()}
                style={({ pressed }) => [styles.payButton, pressed && { opacity: 0.82 }]}
              >
                <Ionicons name="checkmark-circle-outline" size={17} color={colors.forest} />
                <Text style={styles.payButtonText}>Mark as paid · {inr(order.total)}</Text>
              </Pressable>
            ) : (
              <View style={styles.paidNote}>
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.emerald} />
                <Text style={styles.paidNoteText}>
                  {order.paymentStatus === "refunded"
                    ? "Refunded to the customer's original method."
                    : "Settled in full. Nothing left to collect."}
                </Text>
              </View>
            )}
          </Card>
        </FadeIn>

        {order.note ? (
          <FadeIn index={5}>
            <SectionHeading title="A note" />
            <Card tone="sand" style={{ marginTop: 10 }}>
              <Text style={styles.note}>{order.note}</Text>
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn index={6}>
          <Card style={styles.expected}>
            <Ionicons name="calendar-outline" size={17} color={colors.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={styles.expectedLabel}>
                {order.status === "delivered" ? "Delivered around" : "Expected"}
              </Text>
              <Text style={styles.expectedValue}>{shortDate(order.expectedAt)}</Text>
            </View>
            {customer ? (
              <Pressable
                onPress={() => router.push(`/customer/${customer.id}`)}
                style={styles.viewCustomer}
              >
                <Text style={styles.viewCustomerText}>Customer</Text>
                <Ionicons name="chevron-forward" size={13} color={colors.forest} />
              </Pressable>
            ) : null}
          </Card>
        </FadeIn>
      </ScrollView>

      {next && (next !== "shipped" || user?.role === "admin") ? (
        <View style={styles.footer}>
          {next === "shipped" && <TextInput placeholder={order.courierPartner || "Courier name"} accessibilityLabel="Courier name" maxLength={100} value={courier} onChangeText={setCourier} style={{ padding: 12, color: colors.forest }} />}
          <Pressable
            disabled={next === "shipped" && !courier.trim() && !order.courierPartner}
            onPress={() => void move()}
            style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.99 }] }]}
          >
            <Text style={styles.actionText}>Move to {titleCase(next)}</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.card} />
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalRow}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: 20, paddingBottom: 130, gap: 18 },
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
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: colors.mintSoft,
    borderRadius: radius.md,
    padding: 12,
  },
  toastText: { flex: 1, fontFamily: fonts.medium, fontSize: 11.5, color: colors.forest },
  customer: { flexDirection: "row", alignItems: "center", gap: 12, padding: 15 },
  customerName: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  customerMeta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 3 },
  call: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelled: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  cancelledText: { flex: 1, fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17, color: colors.inkSoft },
  step: { flexDirection: "row", gap: 12 },
  stepRail: { alignItems: "center", width: 22 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.paperDeep,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  stepDotDone: { backgroundColor: colors.emerald },
  stepDotCurrent: { backgroundColor: colors.forest, transform: [{ scale: 1.08 }] },
  stepLine: { flex: 1, width: 2, backgroundColor: colors.paperDeep, marginVertical: 3 },
  stepLineDone: { backgroundColor: colors.mint },
  stepTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepTitle: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.inkFaint },
  stepTitleDone: { color: colors.forest },
  stepNow: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.emerald,
    backgroundColor: colors.mintSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  stepDetail: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: 11 },
  itemSwatch: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  itemName: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.ink },
  itemMeta: { fontFamily: fonts.body, fontSize: 10, color: colors.inkSoft, marginTop: 2 },
  itemTotal: { fontFamily: fonts.bold, fontSize: 12, color: colors.forest },
  totals: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    gap: 6,
  },
  totalRow: { flexDirection: "row", justifyContent: "space-between" },
  totalLabel: { fontFamily: fonts.body, fontSize: 11.5, color: colors.inkSoft },
  totalValue: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.ink },
  grand: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    marginTop: 3,
  },
  grandLabel: { fontFamily: fonts.bold, fontSize: 13, color: colors.forest },
  grandValue: { fontFamily: fonts.display, fontSize: 21, color: colors.forest },
  payTop: { flexDirection: "row", alignItems: "center" },
  payLabel: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  payMethod: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink, marginTop: 3 },
  payButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.md,
    height: 46,
  },
  payButtonText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.forest },
  paidNote: { flexDirection: "row", alignItems: "center", gap: 8 },
  paidNoteText: { flex: 1, fontFamily: fonts.body, fontSize: 11, lineHeight: 16, color: colors.inkSoft },
  note: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 20, color: colors.inkSoft },
  expected: { flexDirection: "row", alignItems: "center", gap: 11, padding: 14 },
  expectedLabel: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  expectedValue: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.ink, marginTop: 2 },
  viewCustomer: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewCustomerText: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.forest },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: "rgba(246,242,232,0.94)",
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.forest,
    ...shadow,
  },
  actionText: { fontFamily: fonts.bold, fontSize: 14, color: colors.card },
});
