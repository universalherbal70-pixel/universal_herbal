import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, StyleSheet } from "react-native";
import { colors, fonts } from "@/theme";

const icons = {
  index: ["grid-outline", "grid"] as const,
  customers: ["people-outline", "people"] as const,
  orders: ["receipt-outline", "receipt"] as const,
  inventory: ["cube-outline", "cube"] as const,
  notifications: ["notifications-outline", "notifications"] as const,
  settings: ["settings-outline", "settings"] as const,
};

export default function TabsLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.forest,
          tabBarInactiveTintColor: colors.inkFaint,
          sceneStyle: { backgroundColor: colors.paper },
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.label,
          tabBarItemStyle: styles.item,
          tabBarBackground: () => (
            <BlurView intensity={Platform.OS === "ios" ? 32 : 60} tint="light" style={styles.blur} />
          ),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Today",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? icons.index[1] : icons.index[0]} size={22} color={color as string} />
            ),
          }}
        />
        <Tabs.Screen
          name="customers"
          options={{
            title: "Customers",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? icons.customers[1] : icons.customers[0]}
                size={22}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="orders"
          options={{
            title: "Orders",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? icons.orders[1] : icons.orders[0]}
                size={22}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="inventory"
          options={{
            title: "Stock",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? icons.inventory[1] : icons.inventory[0]}
                size={22}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            title: "Alerts",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? icons.notifications[1] : icons.notifications[0]}
                size={22}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: "Settings",
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? icons.settings[1] : icons.settings[0]}
                size={22}
                color={color as string}
              />
            ),
          }}
        />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: Platform.OS === "ios" ? 24 : 16,
    height: 72,
    borderRadius: 26,
    borderTopWidth: 0,
    backgroundColor: "rgba(255,253,247,0.82)",
    paddingTop: 9,
    paddingBottom: 9,
    overflow: "hidden",
    elevation: 14,
    shadowColor: colors.forest,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 22,
  },
  blur: { flex: 1, backgroundColor: "transparent" },
  item: { borderRadius: 20 },
  label: { fontFamily: fonts.semibold, fontSize: 10, marginTop: 2 },
});
