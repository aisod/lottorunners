import { useEffect } from "react";
import { View } from "react-native";
import { BrandArt } from "../src/components/BrandArt";
import { AccountEntry } from "../src/components/AccountEntry";
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Stack, SplashScreen, useGlobalSearchParams, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Screen, Body, Button, Skeleton, ListRow } from "../src/ui";
import { AccountActions } from "../src/components/AccountActions";
import { StoreProvider, useStore } from "../src/store";

void SplashScreen.preventAutoHideAsync().catch(() => {});
function LaunchScreen() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
      }}
    >
      <BrandArt name="logo" size={168} />
      <Body>We run for you</Body>
    </View>
  );
}
function Navigator() {
  const { account, role, loadingJobs, jobsError, retryJobs, pricingState } = useStore();
  const segments: string[] = useSegments();
  const { code } = useGlobalSearchParams();
  const screen = segments[segments.length - 1];
  const pricingScreens = [
    "choose-service",
    "choose-errand-type",
    "errand-details",
    "delivery-request",
    "truck-size",
    "moving-details",
    "review-schedule",
    "bulk-request",
    "bulk-review",
    "earnings",
  ];
  const needsPricing =
    pricingScreens.includes(screen) ||
    (role === "runner" && ["dashboard", "(tabs)", "index", "wallet"].includes(screen));
  const jobScreens = [
    "activity",
    "matching-runner",
    "tracking-runner",
    "live-job-tracking",
    "rate-runner",
    "review-schedule",
    "scheduled-booking",
    "active-job",
    "dashboard",
    "payments",
    "incoming-job-alert",
    "performance",
    "activity-history",
    "earnings",
    "team",
    "invoicing",
    "spending-analytics",
    "bulk-review",
  ];
  const needsJobs =
    jobScreens.includes(screen) ||
    ((role === "business" || role === "runner") && ["(tabs)", "index", "wallet"].includes(screen));

  if (account.failure)
    return (
      <Screen>
        <Body>{account.failure}</Body>
        <Button label="Retry" onPress={account.retry} />
        {account.session && <AccountActions signOutOnly />}
      </Screen>
    );
  if (!account.ready) return <LaunchScreen />;
  const authLink = screen === "reset-password" || (screen === "signin" && typeof code === "string");
  if (account.roleChoices.length && !authLink)
    return (
      <AccountEntry title="Choose your role" detail="These roles are linked to your account.">
        {account.roleChoices.map((role) => (
          <ListRow
            key={role}
            title={role.charAt(0).toUpperCase() + role.slice(1)}
            subtitle={
              {
                customer: "Book and track a service",
                runner: "View your jobs",
                business: "Manage dispatches",
                admin: "Open administration",
              }[role]
            }
            onPress={() => account.chooseRole(role)}
          />
        ))}
        <AccountActions signOutOnly />
      </AccountEntry>
    );
  if (account.signedIn && ((needsJobs && loadingJobs) || (needsPricing && pricingState.loading)))
    return (
      <Screen>
        <Skeleton />
      </Screen>
    );
  if (account.signedIn && ((needsJobs && jobsError) || (needsPricing && pricingState.error)))
    return (
      <Screen>
        <Body>{(needsJobs && jobsError) || pricingState.error}</Body>
        <Button label="Retry" onPress={needsJobs && jobsError ? retryJobs : pricingState.retry} />
        <AccountActions signOutOnly />
      </Screen>
    );
  const signedIn = account.signedIn && !account.recovering;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="help" />
        <Stack.Screen name="notifications" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && role === "runner"}>
        <Stack.Screen name="runner" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && role === "business"}>
        <Stack.Screen name="business" />
      </Stack.Protected>
      <Stack.Screen name="customer" />
    </Stack>
  );
}
export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (!loaded && !error) return <LaunchScreen />;
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Navigator />
    </StoreProvider>
  );
}
