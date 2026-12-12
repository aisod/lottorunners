import { Redirect, Stack, useGlobalSearchParams, useSegments } from "expo-router";
import { useStore } from "../../src/store";
export default function CustomerLayout() {
  const { account, role } = useStore();
  const segments = useSegments();
  const { code } = useGlobalSearchParams();
  const screen = segments[segments.length - 1];
  if (account.recovering && screen !== "reset-password")
    return <Redirect href="/customer/reset-password" />;
  const auth = ["signin", "welcome", "verify", "forgot-password", "reset-password"].includes(
    screen,
  );
  if (!auth && !account.signedIn) return <Redirect href="/customer/signin" />;
  if (!auth && role !== "customer") return <Redirect href="/" />;
  if (
    account.signedIn &&
    auth &&
    screen !== "reset-password" &&
    !(screen === "signin" && typeof code === "string" && code.length > 0) &&
    !(screen === "verify" && account.phoneChallenge)
  )
    return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
