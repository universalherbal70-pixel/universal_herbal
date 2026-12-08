import { Platform } from "react-native";

export const colors = {
  paper: "#F6F2E8",
  paperDeep: "#EDE6D5",
  card: "#FFFDF7",
  forest: "#0E3527",
  forestDeep: "#08271D",
  forestSoft: "#1C4B38",
  emerald: "#2F7A54",
  mint: "#8FC7A8",
  mintSoft: "#DCEBDD",
  gold: "#C58A2C",
  goldSoft: "#F4E4C2",
  clay: "#D97757",
  rose: "#B06A6A",
  violet: "#A06B9A",
  sky: "#4E7A8A",
  avatarBlue: "#155CA8",
  avatarBorder: "#B8DBFF",
  ink: "#15231D",
  inkSoft: "#55655C",
  inkFaint: "#8A968E",
  line: "rgba(14, 53, 39, 0.10)",
  lineStrong: "rgba(14, 53, 39, 0.18)",
  white: "#FFFFFF",
  overlay: "rgba(8, 39, 29, 0.55)",
};

export const fonts = {
  body: "Manrope_400Regular",
  medium: "Manrope_500Medium",
  semibold: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
  display: "Fraunces_600SemiBold",
  displayRegular: "Fraunces_400Regular",
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  pill: 999,
};

export const shadow = Platform.select({
  ios: {
    shadowColor: "#0E3527",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
  },
  android: { elevation: 6 },
  default: {},
});

export const softShadow = Platform.select({
  ios: {
    shadowColor: "#0E3527",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
  },
  android: { elevation: 2 },
  default: {},
});

export const categoryAccents: Record<string, string> = {
  adaptogens: "#2F7A54",
  immunity: "#C58A2C",
  digestive: "#7A8F3C",
  "skin-hair": "#B06A6A",
  women: "#A06B9A",
  mens: "#4E7A8A",
  bulk: "#8A7A5A",
};

export const statusColors = {
  active: { bg: "#E4F0E7", fg: "#256B48" },
  vip: { bg: "#F7EACD", fg: "#92631B" },
  "at-risk": { bg: "#F7E1DE", fg: "#A3453C" },
  new: { bg: "#E1ECF5", fg: "#356B8C" },
  contacted: { bg: "#E1ECF5", fg: "#356B8C" },
  qualified: { bg: "#E4F0E7", fg: "#256B48" },
  proposal: { bg: "#F7EACD", fg: "#92631B" },
  negotiation: { bg: "#EAE3F3", fg: "#6C4B8E" },
  inactive: { bg: "#ECE9E1", fg: "#6C766F" },
  pending: { bg: "#ECE9E1", fg: "#6C766F" },
  confirmed: { bg: "#E1ECF5", fg: "#356B8C" },
  packed: { bg: "#EAE3F3", fg: "#6C4B8E" },
  shipped: { bg: "#F7EACD", fg: "#92631B" },
  delivered: { bg: "#E4F0E7", fg: "#256B48" },
  cancelled: { bg: "#F7E1DE", fg: "#A3453C" },
  paid: { bg: "#E4F0E7", fg: "#256B48" },
  partial: { bg: "#F7EACD", fg: "#92631B" },
  overdue: { bg: "#F7E1DE", fg: "#A3453C" },
  refunded: { bg: "#EAE3F3", fg: "#6C4B8E" },
  healthy: { bg: "#E4F0E7", fg: "#256B48" },
  low: { bg: "#F7EACD", fg: "#92631B" },
  critical: { bg: "#F8E3D3", fg: "#A65A23" },
  out: { bg: "#F7E1DE", fg: "#A3453C" },
  won: { bg: "#E4F0E7", fg: "#256B48" },
  lost: { bg: "#F7E1DE", fg: "#A3453C" },
} as const;
