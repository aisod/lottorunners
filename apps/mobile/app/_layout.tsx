import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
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
import {
  Stack,
  SplashScreen,
  router,
  useGlobalSearchParams,
  usePathname,
  useSegments,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Screen, Body, Button, ListRow, Title } from "../src/ui";
import { AccountActions } from "../src/components/AccountActions";
import { StoreProvider, useStore } from "../src/store";

import { reportError } from "../src/report";
import { NetworkProvider, useNetwork } from "../src/network";
import { OfflineBanner } from "../src/ui/OfflineBanner";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ToastProvider } from "../src/ui/feedback/Toast";
import { PermissionHost } from "../src/ui/feedback/PermissionHost";

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, "root boundary");
  }, [error]);
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        gap: 16,
        backgroundColor: "#FFFFFF",
      }}
    >
      <BrandArt name="logo" size={100} />
      <Title>Something went wrong</Title>
      <Body>Please try again.</Body>
      <Button
        label="Try again"
        onPress={() => {
          void retry();
        }}
      />
      <Button
        label="Go home"
        variant="secondary"
        onPress={() => {
          void retry().then(() => router.replace("/"));
        }}
      />
    </View>
  );
}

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
      <ActivityIndicator />
      <Body>Getting things ready…</Body>
    </View>
  );
}
function Navigator({ fontsReady }: { fontsReady: boolean }) {
  const { account, role } = useStore();
  const { online } = useNetwork();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const lastRoute = useRef("/");
  const expiryHandled = useRef(false);
  if (account.signedIn && !account.sessionEnded) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string" && !/code|token|password|secret/i.test(key)) query.append(key, value);
    }
    lastRoute.current = pathname + (query.toString() ? `?${query.toString()}` : "");
  }
  useEffect(() => {
    if (!account.sessionEnded) { expiryHandled.current = false; return; }
    if (!account.session && !expiryHandled.current) {
      expiryHandled.current = true;
      router.replace("/customer/signin");
    } else if (account.signedIn && account.profile && expiryHandled.current) {
      const destination = account.session?.user.id === account.sessionEnded.userId ? lastRoute.current : "/";
      account.clearSessionEnded();
      router.replace(destination as never);
    }
  }, [account.sessionEnded, account.session, account.signedIn, account.profile]);
  const previousOnline = useRef(online);
  const launchRef = useRef({ account, timedOut: false });
  const [slow, setSlow] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [launchAttempt, setLaunchAttempt] = useState(0);
  const splashHidden = useRef(false);
  launchRef.current = { account, timedOut };
  useEffect(() => {
    const reconnected = !previousOnline.current && online;
    previousOnline.current = online;
    if (reconnected && (launchRef.current.account.failure || launchRef.current.timedOut)) {
      setTimedOut(false);
      setLaunchAttempt((n) => n + 1);
      launchRef.current.account.retry();
    }
  }, [online]);
  useEffect(() => {
    const slowTimer = setTimeout(() => setSlow(true), 2500);
    const timeout = setTimeout(() => setTimedOut(true), 10000);
    return () => {
      clearTimeout(slowTimer);
      clearTimeout(timeout);
    };
  }, [launchAttempt]);
  useEffect(() => {
    if (
      !splashHidden.current &&
      fontsReady &&
      (account.ready || account.failure || slow || timedOut)
    ) {
      splashHidden.current = true;
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady, account.ready, account.failure, slow, timedOut]);
  const segments: string[] = useSegments();
  const { code } = useGlobalSearchParams();
  const screen = segments[segments.length - 1];
  if (!fontsReady) return null;
  if (account.failure || (!account.ready && timedOut))
    return (
      <Screen>
        <Title>{online ? "Couldn't reach Lotto Runners" : "You're offline"}</Title>
        <Body>Please check your connection and try again.</Body>
        <Button
          label="Retry"
          onPress={() => {
            setTimedOut(false);
            setLaunchAttempt((n) => n + 1);
            account.retry();
          }}
        />
        {account.session && <Button label="Sign out" variant="secondary" onPress={() => { void account.signOut(); }} />}
      </Screen>
    );
  if (!account.ready) return slow ? <LaunchScreen /> : null;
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
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <NetworkProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
          <OfflineBanner />
          <Navigator fontsReady={!!(loaded || error)} />
          <PermissionHost />
        </SafeAreaView>
      </StoreProvider>
        </NetworkProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
