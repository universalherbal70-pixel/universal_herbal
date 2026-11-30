import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { ChartPoint } from "@herbal/types";
import { colors, fonts, radius } from "@/theme";
import { compactInr } from "@/format";

function pathFor(values: number[], width: number, height: number, padding = 3): string {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length === 1 ? 0 : width / (values.length - 1);
  return values
    .map((value, index) => {
      const x = index * step;
      const y = height - padding - ((value - min) / span) * (height - padding * 2);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function Sparkline({
  values,
  width = 120,
  height = 38,
  color = colors.mint,
  fill = "rgba(255,253,247,0.16)",
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: string;
}) {
  const line = pathFor(values, width, height);
  const area = line ? `${line} L${width} ${height} L0 ${height} Z` : "";
  return (
    <Svg width={width} height={height}>
      {area ? <Path d={area} fill={fill} /> : null}
      <Path d={line} stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function RevenueBars({
  data,
  compact = false,
}: {
  data: ChartPoint[];
  compact?: boolean;
}) {
  const max = Math.max(...data.map((point) => point.value), 1);
  return (
    <View style={[styles.wrap, compact && { height: 118 }]}>
      {data.map((point, index) => {
        const height = Math.max(8, (point.value / max) * (compact ? 70 : 96));
        const isLast = index === data.length - 1;
        return (
          <View key={`${point.label}-${index}`} style={styles.barColumn}>
            {!compact && isLast ? (
              <Text style={styles.topValue}>{compactInr(point.value)}</Text>
            ) : null}
            <View style={styles.barTrack}>
              <Animated.View
                entering={FadeInDown.delay(index * 55).duration(520).springify().damping(18)}
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor: isLast ? colors.gold : "rgba(47,122,84,0.30)",
                  },
                ]}
              />
            </View>
            <Text style={[styles.barLabel, isLast && styles.barLabelActive]}>{point.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: 142,
    gap: 6,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  barTrack: { justifyContent: "flex-end", height: 104, width: "100%" },
  bar: { width: "100%", borderRadius: radius.sm, minHeight: 8 },
  barLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.inkFaint,
  },
  barLabelActive: { fontFamily: fonts.bold, color: colors.gold },
  topValue: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.gold,
    marginBottom: 2,
  },
});
