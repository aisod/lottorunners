import { ScreenData } from "../../src/components/ScreenData";
import { Redirect, Stack, useGlobalSearchParams, useSegments } from "expo-router";
import { useStore } from "../../src/store";

const AUTH_SCREENS = [
  "landing",
  "signin",
  "welcome",
  "verify",
  "forgot-password",
  "reset-password",
];

export default function CustomerLayout() {
  const { account, role } = useStore();
  const segments = useSegments();
  const { code } = useGlobalSearchParams();
  const screen = segments[segments.length - 1];
  if (account.recovering && screen !== "reset-password")
    return <Redirect href="/customer/reset-password" />;
  const auth = AUTH_SCREENS.includes(screen);
  if (!auth && !account.signedIn) return <Redirect href="/customer/landing" />;
  if (!auth && role !== "customer") return <Redirect href="/" />;
  if (
    account.signedIn &&
    !account.sessionEnded &&
    auth &&
    screen !== "reset-password" &&
    !(screen === "signin" && typeof code === "string" && code.length > 0) &&
    !(screen === "verify" && account.phoneChallenge)
  )
    return <Redirect href="/" />;
  return (
    <Stack
      initialRouteName="landing"
      screenLayout={({ route, children }) => (
        <ScreenData screen={route.name}>{children}</ScreenData>
      )}
      screenOptions={{ headerShown: false }}
    />
  );
}
