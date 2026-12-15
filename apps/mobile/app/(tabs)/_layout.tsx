import { ScreenData } from "../../src/components/ScreenData";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "../../src/ui/theme";
import { useStore } from "../../src/store";

type IconName = ComponentProps<typeof Ionicons>["name"];

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: string; size: number }) {
    return <Ionicons name={name} color={color} size={size} />;
  };

export default function TabsLayout() {
  const { role } = useStore();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenLayout={({ route, children }) => (
        <ScreenData screen={route.name}>{children}</ScreenData>
      )}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.body,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: colors.canvas,
          borderTopColor: colors.hairline,
          height: 49 + insets.bottom + 12 * fontScale,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: role === "customer" ? "Home" : "Dashboard",
          tabBarIcon: icon("home"),
          headerShown: role !== "customer",
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{ title: "Activity", tabBarIcon: icon("list"), headerShown: role !== "customer" }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: role === "runner" ? "Earnings" : role === "business" ? "Invoices" : "Wallet",
          tabBarIcon: icon("wallet"),
          href: role === "admin" ? null : "/wallet",
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", tabBarIcon: icon("person"), headerShown: role !== "customer" }}
      />
    </Tabs>
  );
}
