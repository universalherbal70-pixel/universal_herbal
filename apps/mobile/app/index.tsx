import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { colors } from "@/theme";
import { useApp } from "@/store";

export default function Index() {
  const { hydrated, signedIn } = useApp();

  if (!hydrated) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  return <Redirect href={signedIn ? "/(tabs)" : "/login"} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: colors.forest,
    alignItems: "center",
    justifyContent: "center",
  },
});
