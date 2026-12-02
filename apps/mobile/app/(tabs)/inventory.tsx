import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { movementLabel, stockHealthOf } from "@herbal/shared";
import type { StockHealth } from "@herbal/types";
import {
  Card,
  Chip,
  EmptyState,
  FadeIn,
  Pill,
  ProgressBar,
  Screen,
} from "@/components/ui";
import { errorMessage } from "@/api";
import { compactInr, inr, shortDate } from "@/format";
import { colors, fonts, radius } from "@/theme";
import { useApp } from "@/store";

const filters: Array<{ id: "all" | "low" | "healthy" | "out"; label: string }> = [
  { id: "all", label: "All stock" },
  { id: "low", label: "Low & critical" },
  { id: "healthy", label: "Healthy" },
  { id: "out", label: "Out of stock" },
];

const healthColor: Record<StockHealth, string> = {
  healthy: colors.emerald,
  low: colors.gold,
  critical: colors.clay,
  out: colors.rose,
};

export default function InventoryScreen() {
  const { products, movements, restock, user } = useApp();
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [lastAction, setLastAction] = useState("");

  const withHealth = useMemo(
    () =>
      products.map((product) => ({
        ...product,
        health: stockHealthOf(product.stock, product.reorderLevel),
      })),
    [products],
  );

  const filtered = withHealth.filter((product) => {
    if (filter === "all") return true;
    if (filter === "out") return product.health === "out";
    if (filter === "healthy") return product.health === "healthy";
    return product.health === "low" || product.health === "critical";
  });

  const onHand = products.reduce((sum, product) => sum + product.stock, 0);
  const stockValue = products.reduce((sum, product) => sum + product.stock * product.cost, 0);
  const lowCount = withHealth.filter((product) =>
    ["low", "critical", "out"].includes(product.health),
  ).length;

  const handleRestock = async (productId: string, name: string) => {
    try {
      const movement = await restock(productId, 50);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setLastAction(`Added ${movement.quantity} units to ${name}.`);
    } catch (reason) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setLastAction(errorMessage(reason));
    }
  };

  return (
    <Screen
      eyebrow="The pantry"
      title="Inventory"
      subtitle="Every jar, pouch and bottle — counted, rested and ready to travel."
    >
      <FadeIn index={0} style={styles.summaryRow}>
        <Summary label="On hand" value={`${onHand}`} hint="units" />
        <Summary label="Stock value" value={compactInr(stockValue)} hint="at cost" />
        <Summary label="Needs care" value={`${lowCount}`} hint="SKUs" alert={lowCount > 0} />
      </FadeIn>

      <FadeIn index={1}>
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

      {lastAction ? (
        <FadeIn index={2}>
          <View style={styles.toast}>
            <Ionicons name="leaf-outline" size={16} color={colors.emerald} />
            <Text style={styles.toastText}>{lastAction}</Text>
          </View>
        </FadeIn>
      ) : null}

      <View style={{ gap: 10 }}>
        {filtered.map((product, index) => (
          <FadeIn key={product.id} index={index + 2}>
            <Card style={styles.product}>
              <View style={styles.productTop}>
                <View style={[styles.swatch, { backgroundColor: product.accent[0] }]} />
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text numberOfLines={1} style={styles.name}>
                      {product.name}
                    </Text>
                    <Pill label={product.health} tone={product.health} />
                  </View>
                  <Text style={styles.meta}>
                    {product.sku} · {product.unit} · {product.warehouse}
                  </Text>
                </View>
              </View>

              <View style={styles.stockLine}>
                <View style={{ flex: 1, gap: 7 }}>
                  <View style={styles.stockNumbers}>
                    <Text style={styles.onHand}>{product.stock} on hand</Text>
                    <Text style={styles.reorder}>reorder at {product.reorderLevel}</Text>
                  </View>
                  <ProgressBar
                    value={product.stock}
                    max={Math.max(product.reorderLevel * 2, 1)}
                    color={healthColor[product.health]}
                    height={7}
                  />
                </View>
                {user?.role === "admin" ? <Pressable
                  onPress={() => void handleRestock(product.id, product.name)}
                  style={({ pressed }) => [styles.restock, pressed && { opacity: 0.75 }]}
                  accessibilityLabel={`Restock ${product.name}`}
                >
                  <Ionicons name="add" size={16} color={colors.forest} />
                  <Text style={styles.restockText}>50</Text>
                </Pressable> : null}
              </View>

              <View style={styles.productFoot}>
                <Text style={styles.price}>{inr(product.price)}</Text>
                <Text style={styles.sold}>{product.soldThisMonth} sold this month</Text>
              </View>
            </Card>
          </FadeIn>
        ))}
        {filtered.length === 0 ? (
          <EmptyState
            icon="cube-outline"
            title="Nothing in this corner"
            detail="Every SKU in this filter is accounted for. Try another shelf."
          />
        ) : null}
      </View>

      <FadeIn index={7}>
        <View style={styles.movementHeader}>
          <Text style={styles.movementTitle}>Recent movements</Text>
          <Text style={styles.movementCount}>{movements.length} events</Text>
        </View>
        <Card style={{ marginTop: 10, gap: 14 }}>
          {movements.length === 0 ? (
            <Text style={styles.empty}>No stock movements yet.</Text>
          ) : null}
          {movements.slice(0, 5).map((movement) => {
            const product = products.find((item) => item.id === movement.productId);
            const incoming = movement.quantity > 0;
            return (
              <View key={movement.id} style={styles.movement}>
                <View
                  style={[
                    styles.movementIcon,
                    { backgroundColor: incoming ? colors.mintSoft : colors.paperDeep },
                  ]}
                >
                  <Ionicons
                    name={incoming ? "arrow-down" : "arrow-up"}
                    size={14}
                    color={incoming ? colors.emerald : colors.clay}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.movementName}>
                    {product?.name ?? "Product"}
                  </Text>
                  <Text style={styles.movementMeta}>
                    {movementLabel(movement.type)} · {movement.reference}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text
                    style={[
                      styles.movementQty,
                      { color: incoming ? colors.emerald : colors.clay },
                    ]}
                  >
                    {incoming ? "+" : ""}
                    {movement.quantity}
                  </Text>
                  <Text style={styles.movementDate}>{shortDate(movement.createdAt)}</Text>
                </View>
              </View>
            );
          })}
        </Card>
      </FadeIn>
    </Screen>
  );
}

function Summary({
  label,
  value,
  hint,
  alert,
}: {
  label: string;
  value: string;
  hint: string;
  alert?: boolean;
}) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, alert && { color: colors.clay }]}>{value}</Text>
      <Text style={styles.summaryHint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: "row", gap: 9 },
  summary: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 2,
  },
  summaryLabel: {
    fontFamily: fonts.semibold,
    fontSize: 8.5,
    letterSpacing: 0.9,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  summaryValue: { fontFamily: fonts.display, fontSize: 20, color: colors.forest },
  summaryHint: { fontFamily: fonts.body, fontSize: 9.5, color: colors.inkSoft },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: colors.mintSoft,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toastText: { flex: 1, fontFamily: fonts.medium, fontSize: 11.5, color: colors.forest },
  product: { padding: 15, gap: 12 },
  productTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  swatch: { width: 34, height: 34, borderRadius: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  meta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 3 },
  stockLine: { flexDirection: "row", alignItems: "center", gap: 12 },
  stockNumbers: { flexDirection: "row", justifyContent: "space-between" },
  onHand: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.ink },
  reorder: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkFaint },
  restock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  restockText: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.forest },
  productFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
  },
  price: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.forest },
  sold: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft },
  movementHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  movementTitle: { fontFamily: fonts.display, fontSize: 21, color: colors.forest },
  movementCount: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.inkFaint },
  movement: { flexDirection: "row", alignItems: "center", gap: 10 },
  movementIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  movementName: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
  movementMeta: { fontFamily: fonts.body, fontSize: 10, color: colors.inkFaint, marginTop: 2 },
  movementQty: { fontFamily: fonts.bold, fontSize: 12.5 },
  movementDate: { fontFamily: fonts.body, fontSize: 9.5, color: colors.inkFaint },
  empty: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, textAlign: "center" },
});
