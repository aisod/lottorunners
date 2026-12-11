import { Redirect, Stack } from "expo-router";
import { useStore } from "../../src/store";
export default function Layout() {
  return useStore().role === "business" ? (
    <Stack screenOptions={{ headerShown: false }} />
  ) : (
    <Redirect href="/" />
  );
}
