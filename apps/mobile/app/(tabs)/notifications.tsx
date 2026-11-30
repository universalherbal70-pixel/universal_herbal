import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Notification } from "@herbal/types";
import { api, errorMessage } from "@/api";
import { Card, FadeIn, Pill, PressableScale, Screen } from "@/components/ui";
import { longDate, titleCase } from "@/format";
import { colors, fonts, radius } from "@/theme";

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.notifications(1);
      setItems(result.data);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (item: Notification) => {
    if (item.readAt) return;
    setBusy(item.id);
    try {
      await api.markNotificationRead(item.id);
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry,
        ),
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  };

  const markAll = async () => {
    setBusy("all");
    try {
      const result = await api.markAllNotificationsRead();
      if (result.updated > 0) await load();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setBusy(id);
    try {
      await api.deleteNotification(id);
      setItems((current) => current.filter((entry) => entry.id !== id));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  };

  const unread = items.filter((item) => !item.readAt).length;

  return (
    <Screen
      eyebrow="Workspace inbox"
      title="Notifications"
      subtitle="Import, export and stock events delivered by the background worker."
      headerRight={
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            void load();
          }}
          style={styles.refresh}
          accessibilityLabel="Refresh notifications"
        >
          <Ionicons name="refresh-outline" size={20} color={colors.forest} />
        </Pressable>
      }
    >
      <FadeIn index={0}>
        <Card style={styles.summary}>
          <View style={styles.summaryIcon}>
            <Ionicons name="notifications-outline" size={22} color={colors.forest} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>{unread} unread</Text>
            <Text style={styles.summaryMeta}>{items.length} notification{items.length === 1 ? "" : "s"} in your inbox</Text>
          </View>
          <PressableScale onPress={() => void markAll()} disabled={unread === 0 || busy !== null}>
            <Pill label="Mark all read" tone="active" />
          </PressableScale>
        </Card>
      </FadeIn>

      {error ? (
        <FadeIn index={1}>
          <Card tone="sand" style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        </FadeIn>
      ) : null}

      <FadeIn index={2}>
        {loading && items.length === 0 ? (
          <Card style={styles.empty}>
            <ActivityIndicator color={colors.forest} />
            <Text style={styles.emptyText}>Loading notifications…</Text>
          </Card>
        ) : items.length === 0 ? (
          <Card style={styles.empty}>
            <Ionicons name="leaf-outline" size={28} color={colors.inkFaint} />
            <Text style={styles.emptyText}>Your inbox is quiet.</Text>
            <Text style={styles.emptyMeta}>Queued imports, exports and alerts will show up here.</Text>
          </Card>
        ) : (
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {items.map((item) => (
              <Card
                key={item.id}
                style={[styles.item, item.readAt ? styles.read : null]}
              >
                <View style={styles.itemTop}>
                  <Text style={styles.itemType}>{titleCase(item.type)}</Text>
                  <Text style={styles.itemDate}>{longDate(item.createdAt)}</Text>
                </View>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
                <View style={styles.itemActions}>
                  {item.href ? (
                    <Pressable
                      onPress={() => {
                        if (item.href?.startsWith("/settings")) router.push(item.href as never);
                      }}
                    >
                      <Text style={styles.action}>Open</Text>
                    </Pressable>
                  ) : null}
                  {!item.readAt ? (
                    <Pressable onPress={() => void markRead(item)} disabled={busy === item.id}>
                      <Text style={styles.action}>Mark read</Text>
                    </Pressable>
                  ) : null}
                  <Pressable onPress={() => void remove(item.id)} disabled={busy === item.id}>
                    <Text style={[styles.action, styles.danger]}>Delete</Text>
                  </Pressable>
                </View>
              </Card>
            ))}
          </ScrollView>
        )}
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  refresh: { padding: 6 },
  summary: { padding: 18, flexDirection: "row", alignItems: "center", gap: 12 },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.mint,
  },
  summaryTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.forest },
  summaryMeta: { fontFamily: fonts.body, fontSize: 12, color: colors.inkFaint, marginTop: 2 },
  error: { padding: 14 },
  errorText: { fontFamily: fonts.body, fontSize: 12, color: colors.clay },
  empty: { padding: 32, alignItems: "center", gap: 8 },
  emptyText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  emptyMeta: { fontFamily: fonts.body, fontSize: 12, color: colors.inkFaint, textAlign: "center" },
  list: { flexGrow: 0 },
  item: { padding: 16, marginBottom: 10, gap: 5 },
  read: { opacity: 0.68 },
  itemTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemType: { fontFamily: fonts.bold, fontSize: 10, color: colors.forest, textTransform: "uppercase" },
  itemDate: { fontFamily: fonts.body, fontSize: 10, color: colors.inkFaint },
  itemTitle: { fontFamily: fonts.display, fontSize: 16, color: colors.ink },
  itemBody: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, lineHeight: 18 },
  itemActions: { flexDirection: "row", gap: 16, marginTop: 6 },
  action: { fontFamily: fonts.bold, fontSize: 11, color: colors.forest },
  danger: { color: colors.clay },
});
