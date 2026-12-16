import { ScreenData } from "./ScreenData";
import { Stack, Redirect, router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "../store";
import { openRoleTab, roleTabs } from "../role-tabs";
import { colors, fonts } from "../ui/theme";
export function RoleLayout({ role }: { role: "runner" | "business" }) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return useStore().role === role ? (
    <View style={{ flex: 1 }}>
      <Stack
        screenLayout={({ route, children }) => (
          <ScreenData screen={route.name}>{children}</ScreenData>
        )}
        screenOptions={{ headerShown: false }}
      />
      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.canvas,
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
          height: 49 + insets.bottom + 12 * fontScale,
          paddingBottom: insets.bottom,
        }}
      >
        {roleTabs(role).map((tab) => (
          <Pressable
            key={tab.href}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            onPress={() => openRoleTab(router, tab.href)}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
          >
            <Ionicons name={tab.icon} size={24} color={colors.body} />
            <Text style={{ color: colors.body, fontFamily: fonts.semibold, fontSize: 12 }}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : (
    <Redirect href="/" />
  );
}
