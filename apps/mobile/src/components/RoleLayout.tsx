import { ScreenData } from "./ScreenData";
import { Stack, Redirect } from "expo-router";
import { useStore } from "../store";
export function RoleLayout({ role }: { role: "runner" | "business" }) {
  return useStore().role === role ? (
    <Stack
      screenLayout={({ route, children }) => (
        <ScreenData screen={route.name}>{children}</ScreenData>
      )}
      screenOptions={{ headerShown: false }}
    />
  ) : (
    <Redirect href="/" />
  );
}
