import { Stack, Redirect } from "expo-router";
import { useStore } from "../store";
export function RoleLayout({ role }: { role: "runner" | "business" }) {
  return useStore().role === role ? (
    <Stack screenOptions={{ headerShown: false }} />
  ) : (
    <Redirect href="/" />
  );
}
