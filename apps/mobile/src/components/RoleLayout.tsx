import { useEffect, useState } from "react";
import { ScreenData } from "./ScreenData";
import { Stack, Redirect, router, usePathname } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View, useWindowDimensions, Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "../store";
import { openRoleTab, roleTabs } from "../role-tabs";
import { colors, fonts } from "../ui/theme";
export function RoleLayout({ role }: { role: "runner" | "business" }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const { fontScale } = useWindowDimensions();
  return useStore().role === role ? (
    <View style={{ flex: 1 }}>
      <Stack
        screenLayout={({ route, children }) => (
          <ScreenData screen={route.name}>{children}</ScreenData>
        )}
        screenOptions={{ headerShown: false }}
      />
      {!(Platform.OS === "android" && keyboardOpen) && <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.canvas,
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
          height: 49 + insets.bottom + 12 * fontScale,
          paddingBottom: insets.bottom,
        }}
      >
        {roleTabs(role).map((tab) => {
          const selected = tab.href === "/" ? pathname === `/${role}/dashboard` : tab.href === "/wallet" ? pathname === `/${role}/${role === "business" ? "invoicing" : "earnings"}` : pathname === tab.href;
          return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            onPress={() => openRoleTab(router, tab.href)}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
          >
            <Ionicons name={tab.icon} size={24} color={selected ? colors.primary : colors.body} />
            <Text style={{ color: selected ? colors.primary : colors.body, fontFamily: fonts.semibold, fontSize: 12 }}>
              {tab.label}
            </Text>
          </Pressable>
        ); })}
      </View>}
    </View>
  ) : (
    <Redirect href="/" />
  );
}
