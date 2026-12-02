import { Ionicons } from "@expo/vector-icons";
import { brand } from "@herbal/config";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import type { NotificationPreferences } from "@herbal/types";
import { api, errorMessage } from "@/api";
import { Avatar, Card, FadeIn, Pill, PressableScale, Screen } from "@/components/ui";
import { titleCase } from "@/format";
import { useApp } from "@/store";
import { colors, fonts, radius } from "@/theme";

type SettingKey = "lowStockAlerts" | "weeklyDigest" | "orderNotifications";

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, dashboard, user, toggleSetting, signOut, reloadWorkspace } = useApp();
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences>({ inApp: true, email: false });
  const team = dashboard?.team.filter((member) => member.role === "sales") ?? [];

  useEffect(() => {
    api
      .notificationPreferences()
      .then(setPrefs)
      .catch(() => {
        // Defaults stay in place when the API is offline.
      });
  }, []);

  const leave = () => {
    Alert.alert("Sign out?", "You'll need your account credentials to return.", [
      { text: "Stay", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          void signOut().then(() => router.replace("/login"));
        },
      },
    ]);
  };

  const reload = () => {
    if (busy) return;
    setBusy(true);
    void reloadWorkspace()
      .then(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Workspace updated", "The latest data is now on screen.");
      })
      .catch((reason: unknown) => Alert.alert("Couldn't refresh", errorMessage(reason)))
      .finally(() => setBusy(false));
  };

  const onToggle = (key: SettingKey) => {
    void toggleSetting(key).catch((reason: unknown) =>
      Alert.alert("Couldn't save setting", errorMessage(reason)),
    );
  };

  const onPrefToggle = (key: keyof NotificationPreferences) => {
    const previous = prefs;
    const next = { ...previous, [key]: !previous[key] };
    setPrefs(next);
    api.updateNotificationPreferences({ [key]: next[key] }).catch((reason: unknown) => {
      setPrefs(previous);
      Alert.alert("Couldn't save preference", errorMessage(reason));
    });
  };

  const role = titleCase(user?.role ?? "member");

  return (
    <Screen
      eyebrow="Your workspace"
      title="Settings"
      subtitle="Small details that make the whole business feel a little more human."
    >
      <FadeIn index={0}>
        <Card tone="forest" style={styles.profile}>
          <View style={styles.profileTop}>
            <Avatar initials={user?.initials ?? "—"} accent={user?.avatarColor} size={54} light />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.name ?? settings.name ?? "Your account"}</Text>
              <Text style={styles.role}>
                {role} · {user?.email ?? settings.email ?? "—"}
              </Text>
            </View>
            <View style={styles.rolePill}>
              <Ionicons name="shield-checkmark-outline" size={13} color={colors.goldSoft} />
              <Text style={styles.rolePillText}>{role}</Text>
            </View>
          </View>
          <View style={styles.profileFoot}>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatLabel}>Workspace</Text>
              <Text style={styles.profileStatValue} numberOfLines={1}>
                {settings.businessName || "—"}
              </Text>
            </View>
            <View style={styles.profileDivider} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatLabel}>Email</Text>
              <Text style={styles.profileStatValue} numberOfLines={1}>
                {user?.email ?? settings.email ?? "—"}
              </Text>
            </View>
            <View style={styles.profileDivider} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatLabel}>Role</Text>
              <Text style={styles.profileStatValue} numberOfLines={1}>
                {role}
              </Text>
            </View>
          </View>
        </Card>
      </FadeIn>

      <FadeIn index={1}>
        <Text style={styles.sectionTitle}>The details</Text>
        <Card style={styles.list}>
          <Row icon="leaf-outline" label="Business name" value={settings.businessName || "—"} />
          <Row icon="call-outline" label="Phone" value={settings.phone || "—"} />
          <Row icon="location-outline" label="Address" value={settings.address || "—"} multiline />
          <Row icon="document-text-outline" label="GSTIN" value={settings.gstin || "—"} />
          <Row icon="cash-outline" label="Currency" value={settings.currency || "—"} last />
        </Card>
      </FadeIn>

      <FadeIn index={2}>
        <Text style={styles.sectionTitle}>Gentle nudges</Text>
        <Card style={styles.list}>
          <Toggle
            icon="alert-circle-outline"
            label="Low stock alerts"
            detail="A quiet heads-up when a jar runs low."
            value={settings.lowStockAlerts}
            onChange={() => onToggle("lowStockAlerts")}
          />
          <Toggle
            icon="mail-outline"
            label="Weekly digest"
            detail="Monday revenue, pipeline and pantry notes."
            value={settings.weeklyDigest}
            onChange={() => onToggle("weeklyDigest")}
          />
          <Toggle
            icon="notifications-outline"
            label="Order notifications"
            detail="Know the moment an order changes hands."
            value={settings.orderNotifications}
            onChange={() => onToggle("orderNotifications")}
            last
          />
        </Card>
      </FadeIn>

      <FadeIn index={3}>
        <Text style={styles.sectionTitle}>Delivery</Text>
        <Card style={styles.list}>
          <Toggle
            icon="apps-outline"
            label="In-app notifications"
            detail="Keep delivered events in the notification inbox."
            value={prefs.inApp}
            onChange={() => onPrefToggle("inApp")}
          />
          <Toggle
            icon="mail-outline"
            label="Email mirror"
            detail="Send events to the server's configured email webhook."
            value={prefs.email}
            onChange={() => onPrefToggle("email")}
            last
          />
        </Card>
      </FadeIn>

      {user?.role === "admin" ? (
        <FadeIn index={4}>
          <Text style={styles.sectionTitle}>Sales team</Text>
        <Card style={styles.list}>
          {team.length ? (
            team.map((member, index) => (
              <View
                key={member.id}
                style={[styles.member, index === team.length - 1 && { paddingBottom: 0 }]}
              >
                <Avatar initials={member.initials} accent={member.avatarColor} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{member.name}</Text>
                  <Text style={styles.memberMeta}>{member.territory || "—"}</Text>
                </View>
                <Pill label={titleCase(member.role)} tone="active" />
              </View>
            ))
          ) : (
            <Text style={styles.empty}>No sales accounts yet.</Text>
          )}
        </Card>
        </FadeIn>
      ) : null}

      <FadeIn index={5}>
        <Text style={styles.sectionTitle}>Workspace</Text>
        <View style={{ gap: 10 }}>
          <PressableScale onPress={reload} disabled={busy}>
            <Card style={[styles.action, busy && { opacity: 0.7 }]}>
              <View style={[styles.actionIcon, { backgroundColor: colors.goldSoft }]}>
                <Ionicons name="refresh-outline" size={18} color={colors.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>
                  {busy ? "Refreshing…" : "Reload workspace"}
                </Text>
                <Text style={styles.actionMeta}>Fetch the latest customers, orders and insights.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.inkFaint} />
            </Card>
          </PressableScale>

          <Pressable onPress={leave} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
            <Card style={styles.action}>
              <View style={[styles.actionIcon, { backgroundColor: "#F7E1DE" }]}>
                <Ionicons name="log-out-outline" size={18} color={colors.rose} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionTitle, { color: colors.rose }]}>Sign out</Text>
                <Text style={styles.actionMeta}>You'll need your account credentials to return.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.inkFaint} />
            </Card>
          </Pressable>
        </View>
      </FadeIn>

      <Text style={styles.footer}>
        {brand.name} · {brand.product} · v1.0{"\n"}
        Goodness, grown & given.
      </Text>
    </Screen>
  );
}

function Row({
  icon,
  label,
  value,
  last,
  multiline,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  last?: boolean;
  multiline?: boolean;
}) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={16} color={colors.emerald} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue} numberOfLines={multiline ? 2 : 1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function Toggle({
  icon,
  label,
  detail,
  value,
  onChange,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
  value: boolean;
  onChange: () => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={16} color={colors.emerald} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={() => {
          void Haptics.selectionAsync();
          onChange();
        }}
        trackColor={{ false: colors.paperDeep, true: colors.mint }}
        thumbColor={value ? colors.forest : "#F5F1E8"}
        ios_backgroundColor={colors.paperDeep}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { padding: 20, gap: 16 },
  profileTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.card, letterSpacing: -0.3 },
  role: { fontFamily: fonts.body, fontSize: 11, color: "rgba(255,253,247,0.62)", marginTop: 3 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(244,228,194,0.16)",
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  rolePillText: { fontFamily: fonts.bold, fontSize: 9.5, color: colors.goldSoft },
  profileFoot: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,253,247,0.13)",
    paddingTop: 14,
  },
  profileStat: { flex: 1, gap: 2 },
  profileStatLabel: {
    fontFamily: fonts.medium,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "rgba(255,253,247,0.5)",
  },
  profileStatValue: { fontFamily: fonts.bold, fontSize: 12, color: colors.card },
  profileDivider: { width: 1, height: 24, backgroundColor: "rgba(255,253,247,0.14)", marginHorizontal: 10 },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.forest,
    marginBottom: -6,
  },
  list: { padding: 16, gap: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingBottom: 13,
    marginBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.ink },
  rowValue: { fontFamily: fonts.body, fontSize: 11, color: colors.inkSoft, marginTop: 2 },
  rowDetail: { fontFamily: fonts.body, fontSize: 10.5, lineHeight: 15, color: colors.inkSoft, marginTop: 2 },
  member: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  memberName: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.ink },
  memberMeta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 2 },
  empty: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  action: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  actionIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  actionTitle: { fontFamily: fonts.bold, fontSize: 13, color: colors.forest },
  actionMeta: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 2 },
  footer: {
    fontFamily: fonts.body,
    fontSize: 10.5,
    lineHeight: 17,
    textAlign: "center",
    color: colors.inkFaint,
    marginTop: 6,
  },
});
