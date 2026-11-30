import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { colors, fonts, radius, shadow, softShadow, statusColors } from "@/theme";
import { titleCase, type StatusTone } from "@/format";

/* ------------------------------- Screen ------------------------------- */

interface ScreenProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  headerRight?: ReactNode;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightPress?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  title,
  eyebrow,
  subtitle,
  children,
  scroll = true,
  headerRight,
  rightIcon,
  onRightPress,
  contentStyle,
}: ScreenProps) {
  const router = useRouter();
  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {headerRight}
      {rightIcon ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRightPress ?? (() => router.push("/settings"))}
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.65 }]}
        >
          <Ionicons name={rightIcon} size={20} color={colors.forest} />
        </Pressable>
      ) : null}
    </View>
  );

  const body = <View style={[styles.content, contentStyle]}>{children}</View>;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View pointerEvents="none" style={styles.blobOne} />
      <View pointerEvents="none" style={styles.blobTwo} />
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {header}
          {body}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {header}
          {body}
        </View>
      )}
    </SafeAreaView>
  );
}

/* -------------------------------- Card -------------------------------- */

export function Card({
  children,
  style,
  tone = "light",
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "light" | "forest" | "sand";
}) {
  return (
    <View
      style={[
        styles.card,
        tone === "forest" && styles.cardForest,
        tone === "sand" && styles.cardSand,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function FadeIn({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(index * 70).duration(520).springify().damping(20)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/* ------------------------------- Pressable ---------------------------- */

export function PressableScale({
  children,
  onPress,
  style,
  disabled,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.97, { damping: 18, stiffness: 260 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 18, stiffness: 260 });
        }}
        style={({ pressed }) => [pressed && { opacity: 0.92 }, disabled && { opacity: 0.5 }]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------- Text -------------------------------- */

export function SectionHeading({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Pill({ label, tone = "active" }: { label: string; tone?: StatusTone }) {
  const palette = statusColors[tone] ?? statusColors.active;
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{titleCase(label)}</Text>
    </View>
  );
}

export function Avatar({
  initials,
  accent = colors.forest,
  size = 44,
  light,
}: {
  initials: string;
  accent?: string;
  size?: number;
  light?: boolean;
}) {
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: light ? "rgba(255,253,247,0.18)" : `${accent}18`,
          borderColor: light ? "rgba(255,253,247,0.28)" : `${accent}30`,
        },
      ]}
    >
      <Text
        style={{
          fontFamily: fonts.bold,
          fontSize: size * 0.32,
          color: light ? colors.card : accent,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

/* -------------------------------- Inputs ------------------------------ */

export function SearchField({
  value,
  onChangeText,
  placeholder = "Search",
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <Ionicons name="search-outline" size={18} color={colors.inkFaint} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        style={styles.searchInput}
        autoCorrect={false}
        returnKeyType="search"
      />
      {value.length > 0 ? (
        <Pressable onPress={() => onChangeText("")} hitSlop={8}>
          <Ionicons name="close-circle" size={18} color={colors.inkFaint} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/* ------------------------------- Progress ----------------------------- */

export function ProgressBar({
  value,
  max,
  color = colors.emerald,
  height = 7,
}: {
  value: number;
  max: number;
  color?: string;
  height?: number;
}) {
  const ratio = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  return (
    <View style={[styles.progressTrack, { height }]}>
      <View
        style={[
          styles.progressFill,
          { width: `${ratio * 100}%`, backgroundColor: color, height },
        ]}
      />
    </View>
  );
}

export function EmptyState({
  icon = "leaf-outline",
  title,
  detail,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
}) {
  return (
    <Card style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={22} color={colors.emerald} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDetail}>{detail}</Text>
    </Card>
  );
}

/* -------------------------------- Styles ------------------------------ */

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scrollContent: { paddingBottom: 128 },
  content: { paddingHorizontal: 20, gap: 18 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.emerald,
    marginBottom: 6,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.forest,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSoft,
    marginTop: 6,
    maxWidth: 320,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
    ...softShadow,
  },
  blobOne: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(197, 138, 44, 0.10)",
    top: -120,
    right: -110,
  },
  blobTwo: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(47, 122, 84, 0.07)",
    top: 160,
    left: -130,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    ...softShadow,
  },
  cardForest: {
    backgroundColor: colors.forest,
    borderColor: "rgba(255,253,247,0.12)",
    ...shadow,
  },
  cardSand: {
    backgroundColor: colors.paperDeep,
    borderColor: "rgba(14,53,39,0.06)",
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: -4,
  },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 21,
    color: colors.forest,
    letterSpacing: -0.3,
  },
  sectionAction: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.emerald,
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    height: 48,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 0,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: {
    backgroundColor: colors.forest,
    borderColor: colors.forest,
  },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.inkSoft,
  },
  chipTextActive: { color: colors.card },
  progressTrack: {
    width: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.paperDeep,
    overflow: "hidden",
  },
  progressFill: { borderRadius: radius.pill },
  empty: { alignItems: "center", paddingVertical: 30, gap: 8 },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.forest },
  emptyDetail: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.inkSoft,
    textAlign: "center",
    maxWidth: 260,
  },
});
