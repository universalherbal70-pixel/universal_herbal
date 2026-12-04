import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { LeadStage } from "@herbal/types";
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  FadeIn,
  Pill,
  PressableScale,
  ProgressBar,
  SearchField,
} from "@/components/ui";
import { errorMessage } from "@/api";
import { compactInr, shortDate, titleCase } from "@/format";
import { colors, fonts, radius } from "@/theme";
import { useApp } from "@/store";

const stages: LeadStage[] = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
];

const openStages: LeadStage[] = ["new", "contacted", "qualified", "proposal", "negotiation"];

const nextStage: Partial<Record<LeadStage, LeadStage>> = {
  new: "contacted",
  contacted: "qualified",
  qualified: "proposal",
  proposal: "negotiation",
  negotiation: "won",
};

type StageFilter = "all" | LeadStage;

export default function LeadsScreen() {
  const router = useRouter();
  const { leads, advanceLead } = useApp();
  const [filter, setFilter] = useState<StageFilter>("all");
  const [search, setSearch] = useState("");

  const open = leads.filter((lead) => openStages.includes(lead.stage));
  const pipelineValue = open.reduce((sum, lead) => sum + lead.value, 0);
  const weighted = open.reduce((sum, lead) => sum + (lead.value * (lead.probability ?? 0)) / 100, 0);
  const won = leads.filter((lead) => lead.stage === "won").length;
  const closed = leads.filter((lead) => lead.stage === "won" || lead.stage === "lost").length;
  const conversion = closed > 0 ? Math.round((won / closed) * 100) : 0;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesStage = filter === "all" || lead.stage === filter;
      const matchesSearch =
        query.length === 0 ||
        lead.name.toLowerCase().includes(query) ||
        (lead.company ?? "").toLowerCase().includes(query) ||
        lead.city.toLowerCase().includes(query) ||
        lead.tags.some((tag) => tag.toLowerCase().includes(query));
      return matchesStage && matchesSearch;
    });
  }, [leads, filter, search]);

  const advance = async (id: string) => {
    const lead = leads.find((item) => item.id === id);
    const next = lead ? nextStage[lead.stage] : undefined;

    if (!lead || !next) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(
        "This opportunity is closed",
        "Won and lost leads are archived here and cannot be advanced further.",
      );
      return;
    }

    try {
      const result = await advanceLead(id);
      if (!result) return;

      if (result.stage === "won") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(
          "A lovely win",
          `${lead.name} is now marked won. Time to celebrate with a cup of tulsi.`,
        );
      } else {
        void Haptics.selectionAsync();
      }
    } catch (reason) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Couldn't update lead", errorMessage(reason));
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
            <Text style={styles.eyebrow}>Relationships</Text>
            <Text style={styles.headerTitle}>The pipeline</Text>
          </View>
          <View style={styles.headerBadge}>
            <Ionicons name="sparkles-outline" size={19} color={colors.gold} />
          </View>
        </View>

        <FadeIn index={0}>
          <Card tone="forest" style={styles.hero}>
            <Text style={styles.heroEyebrow}>Open pipeline</Text>
            <Text style={styles.heroValue}>{compactInr(pipelineValue)}</Text>
            <Text style={styles.heroHint}>
              {open.length} live opportunities · {compactInr(weighted)} weighted forecast
            </Text>

            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Weighted</Text>
                <Text style={styles.heroStatValue}>{compactInr(weighted)}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Won</Text>
                <Text style={styles.heroStatValue}>{won}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Conversion</Text>
                <Text style={styles.heroStatValue}>{conversion}%</Text>
              </View>
            </View>
          </Card>
        </FadeIn>

        <FadeIn index={1} style={{ gap: 12 }}>
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder="Name, company, city or tag"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingRight: 8 }}
          >
            <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} />
            {stages.map((stage) => (
              <Chip
                key={stage}
                label={titleCase(stage)}
                active={filter === stage}
                onPress={() => setFilter(stage)}
              />
            ))}
          </ScrollView>
        </FadeIn>

        <View style={{ gap: 10 }}>
          {filtered.map((lead, index) => {
            const next = nextStage[lead.stage];
            const closedLead = lead.stage === "won" || lead.stage === "lost";

            return (
              <FadeIn key={lead.id} index={index + 2}>
                <Card style={styles.lead}>
                  <View style={styles.leadTop}>
                    <Avatar initials={lead.initials} accent={lead.accent} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.leadName}>
                        {lead.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.leadCompany}>
                        {lead.company ?? titleCase(lead.source)} · {lead.city}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 5 }}>
                      <Text style={styles.leadValue}>{compactInr(lead.value)}</Text>
                      <Pill label={lead.stage} tone={lead.stage} />
                    </View>
                  </View>

                  <View style={styles.probability}>
                    <View style={styles.probabilityTop}>
                      <Text style={styles.probabilityLabel}>Win probability</Text>
                      <Text style={styles.probabilityValue}>{lead.probability == null ? "Missing" : `${lead.probability}%`}</Text>
                    </View>
                    <ProgressBar
                      value={lead.probability ?? 0}
                      max={100}
                      color={lead.stage === "lost" ? colors.clay : lead.accent}
                      height={6}
                    />
                  </View>

                  <View style={styles.leadMeta}>
                    <View style={styles.metaItem}>
                      <Ionicons name="calendar-outline" size={13} color={colors.inkFaint} />
                      <Text style={styles.metaText}>
                        {closedLead ? "Closed" : "Expected"} {shortDate(lead.expectedCloseAt)}
                      </Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="git-branch-outline" size={13} color={colors.inkFaint} />
                      <Text style={styles.metaText}>{titleCase(lead.source)}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="pricetag-outline" size={13} color={colors.inkFaint} />
                      <Text numberOfLines={1} style={styles.metaText}>
                        {lead.tags.join(" · ")}
                      </Text>
                    </View>
                  </View>

                  <PressableScale
                    accessibilityLabel={
                      next ? `Move ${lead.name} to ${titleCase(next)}` : `${lead.name} is closed`
                    }
                    onPress={() => void advance(lead.id)}
                  >
                    <View style={[styles.advance, closedLead && styles.advanceClosed]}>
                      <Text style={[styles.advanceText, closedLead && styles.advanceTextClosed]}>
                        {next ? `Move to ${titleCase(next)}` : "Archived opportunity"}
                      </Text>
                      <Ionicons
                        name={next ? "arrow-forward" : "checkmark-circle-outline"}
                        size={15}
                        color={next ? colors.emerald : colors.inkFaint}
                      />
                    </View>
                  </PressableScale>
                </Card>
              </FadeIn>
            );
          })}

          {filtered.length === 0 ? (
            <EmptyState
              icon="sparkles-outline"
              title="No leads in this light"
              detail="Nothing matches this stage or search. Try All to see the full pipeline."
            />
          ) : null}
        </View>

        <FadeIn index={filtered.length + 2}>
          <Card tone="sand" style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={colors.emerald} />
            <Text style={styles.noteText}>
              Tap a lead&apos;s footer to move it one stage forward. Reaching a won deal archives it
              with a celebration.
            </Text>
          </Card>
        </FadeIn>
      </ScrollView>
    </SafeAreaView>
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
  headerBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.goldSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: { padding: 20, gap: 10 },
  heroEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: "rgba(255,253,247,0.62)",
  },
  heroValue: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.card,
    marginTop: 2,
    letterSpacing: -0.7,
  },
  heroHint: { fontFamily: fonts.body, fontSize: 11.5, color: "rgba(255,253,247,0.66)" },
  heroStats: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,253,247,0.13)",
    paddingTop: 14,
    marginTop: 8,
  },
  heroStat: { flex: 1, gap: 3 },
  heroStatLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: "rgba(255,253,247,0.55)",
    letterSpacing: 0.3,
  },
  heroStatValue: { fontFamily: fonts.bold, fontSize: 15, color: colors.card },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,253,247,0.14)",
    marginHorizontal: 12,
  },
  lead: { padding: 15, gap: 12 },
  leadTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  leadName: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  leadCompany: { fontFamily: fonts.body, fontSize: 10.5, color: colors.inkSoft, marginTop: 3 },
  leadValue: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.forest },
  probability: { gap: 6 },
  probabilityTop: { flexDirection: "row", justifyContent: "space-between" },
  probabilityLabel: {
    fontFamily: fonts.semibold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  probabilityValue: { fontFamily: fonts.bold, fontSize: 10, color: colors.inkSoft },
  leadMeta: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontFamily: fonts.medium, fontSize: 10, color: colors.inkSoft },
  advance: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.mintSoft,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  advanceClosed: { backgroundColor: colors.paperDeep },
  advanceText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.emerald },
  advanceTextClosed: { color: colors.inkFaint },
  note: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  noteText: { flex: 1, fontFamily: fonts.body, fontSize: 11.5, lineHeight: 17, color: colors.inkSoft },
});
