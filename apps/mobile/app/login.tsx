import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage } from "@/api";
import { useApp } from "@/store";
import { colors, fonts, radius, shadow } from "@/theme";

type Mode = "signIn" | "signUp";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<Mode>("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const drift = useSharedValue(0);
  const breathe = useSharedValue(0);

  useEffect(() => {
    drift.value = withRepeat(withTiming(1, { duration: 9000 }), -1, true);
    breathe.value = withRepeat(withTiming(1, { duration: 6000 }), -1, true);
  }, [drift, breathe]);

  const blobStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: drift.value * 24 },
      { translateY: drift.value * -18 },
      { scale: 1 + breathe.value * 0.08 },
    ],
  }));

  const secondBlob = useAnimatedStyle(() => ({
    transform: [
      { translateX: drift.value * -20 },
      { translateY: breathe.value * 16 },
      { scale: 1 + drift.value * 0.06 },
    ],
  }));

  const submit = async () => {
    if (busy) return;
    setError("");

    if (mode === "signUp" && name.trim().length < 2) {
      setError("Add your name to create an account.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (!email.trim().includes("@") || password.length === 0) {
      setError("Enter your account email and password.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    setBusy(true);
    try {
      if (mode === "signUp") {
        await signUp(name, email, password);
      } else {
        await signIn(email, password);
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)");
    } catch (reason) {
      setError(errorMessage(reason));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode((current) => (current === "signIn" ? "signUp" : "signIn"));
    setError("");
    void Haptics.selectionAsync();
  };

  return (
    <LinearGradient colors={[colors.forestDeep, colors.forest, "#174633"]} style={styles.gradient}>
      <StatusBar style="light" />
      <Animated.View pointerEvents="none" style={[styles.blobGold, blobStyle]} />
      <Animated.View pointerEvents="none" style={[styles.blobMint, secondBlob]} />
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.brandRow}>
              <View style={styles.logoMark}>
                <Ionicons name="leaf" size={20} color={colors.forest} />
              </View>
              <View>
                <Text style={styles.brandName}>Universal Herbal</Text>
                <Text style={styles.brandSub}>Field CRM</Text>
              </View>
            </View>

            <View style={styles.hero}>
              <Text style={styles.tagline}>Goodness,{"\n"}grown & given.</Text>
              <Text style={styles.heroBody}>
                Your customers, orders and the day&apos;s harvest — together in one calm place.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardEyebrow}>
                {mode === "signIn" ? "Welcome back" : "Join the workspace"}
              </Text>
              <Text style={styles.cardTitle}>
                {mode === "signIn" ? "Step into your workspace" : "Create your account"}
              </Text>

              {mode === "signUp" ? (
                <View style={styles.field}>
                  <Text style={styles.label}>Name</Text>
                  <View style={styles.inputRow}>
                    <Ionicons name="person-outline" size={18} color={colors.inkFaint} />
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      autoCapitalize="words"
                      autoCorrect={false}
                      placeholder="Your full name"
                      placeholderTextColor={colors.inkFaint}
                      style={styles.input}
                    />
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="mail-outline" size={18} color={colors.inkFaint} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="you@company.com"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.inkFaint} />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="Your password"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                    onSubmitEditing={() => void submit()}
                  />
                  <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={10}>
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={colors.inkFaint}
                    />
                  </Pressable>
                </View>
              </View>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <Pressable
                onPress={() => void submit()}
                disabled={busy}
                style={({ pressed }) => [
                  styles.submit,
                  pressed && { transform: [{ scale: 0.985 }] },
                  busy && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.submitText}>
                  {busy
                    ? mode === "signIn"
                      ? "Opening…"
                      : "Creating…"
                    : mode === "signIn"
                      ? "Open workspace"
                      : "Create account"}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={colors.card} />
              </Pressable>

              <Pressable onPress={switchMode} style={styles.switchMode}>
                <Text style={styles.switchModeText}>
                  {mode === "signIn"
                    ? "New here? Create an account"
                    : "Already have an account? Sign in"}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.footnote}>
              A calmer way to run the whole herb business.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  scroll: { padding: 24, paddingBottom: 40, flexGrow: 1, justifyContent: "space-between" },
  blobGold: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -110,
    right: -90,
    backgroundColor: "rgba(197,138,44,0.22)",
  },
  blobMint: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    bottom: 80,
    left: -150,
    backgroundColor: "rgba(143,199,168,0.16)",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  logoMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.goldSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: { fontFamily: fonts.bold, fontSize: 14, color: colors.card, letterSpacing: 0.2 },
  brandSub: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.mint,
    marginTop: 2,
  },
  hero: { marginTop: 40, marginBottom: 28 },
  tagline: {
    fontFamily: fonts.display,
    fontSize: 50,
    lineHeight: 54,
    color: colors.card,
    letterSpacing: -1.2,
  },
  heroBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 22,
    color: "rgba(255,253,247,0.72)",
    marginTop: 16,
    maxWidth: 300,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 22,
    gap: 14,
    ...shadow,
  },
  cardEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.emerald,
  },
  cardTitle: { fontFamily: fonts.display, fontSize: 26, color: colors.forest, letterSpacing: -0.4 },
  field: { gap: 7 },
  label: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.inkSoft },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 0,
  },
  error: { fontFamily: fonts.medium, fontSize: 12, color: "#B4483C" },
  submit: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.forest,
    borderRadius: radius.md,
    height: 54,
  },
  submitText: { fontFamily: fonts.bold, fontSize: 14, color: colors.card, letterSpacing: 0.2 },
  switchMode: { alignItems: "center", paddingVertical: 2 },
  switchModeText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.emerald,
    textDecorationLine: "underline",
  },
  footnote: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 18,
    color: "rgba(255,253,247,0.45)",
    textAlign: "center",
    marginTop: 28,
  },
});
