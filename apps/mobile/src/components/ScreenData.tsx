import { useRef, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useNetwork } from "../network";
import { useStore } from "../store";
import { Page } from "../ui/Forms";
import { LoadState } from "../ui/LoadState";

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
  "incoming-job-alert",
  "activity-history",
];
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
  "dispatch-detail",
];

export function screenDataDecision(hasData: boolean, loading: boolean, error: boolean) {
  if (!loading && !error) return "content";
  if (!hasData) return "first-load";
  return error ? "stale-error" : "content";
}

// Keep each navigator mounted while its current screen waits for a data dependency.
export function ScreenData({ screen, children }: { screen: string; children: ReactNode }) {
  const { account, role, loadingJobs, jobsError, retryJobs, pricingState } = useStore();
  const { online } = useNetwork();
  const loaded = useRef({ owner: "", jobs: false, pricing: false });
  const owner = account.profile?.id ?? "";
  if (loaded.current.owner !== owner) loaded.current = { owner, jobs: false, pricing: false };
  if (!loadingJobs && !jobsError) loaded.current.jobs = true;
  if (!pricingState.loading && !pricingState.error) loaded.current.pricing = true;
  const needsPricing =
    pricingScreens.includes(screen) ||
    (role === "runner" && ["dashboard", "(tabs)", "index", "wallet"].includes(screen));
  const needsJobs =
    screen === "index" ||
    jobScreens.includes(screen) ||
    ((role === "business" || role === "runner") && screen === "wallet");

  if (account.signedIn) {
    const jobs = { loading: loadingJobs, error: jobsError, retry: retryJobs };
    const state =
      needsJobs && (jobs.loading || jobs.error)
        ? jobs
        : needsPricing && (pricingState.loading || pricingState.error)
          ? pricingState
          : null;
    const hasData = state === jobs ? loaded.current.jobs : loaded.current.pricing;
    const decision = state ? screenDataDecision(hasData, state.loading, !!state.error) : "content";
    if (state && decision === "first-load")
      return (
        <Page title={state.error ? "Could not load screen" : "Loading"}>
          <LoadState state={state} />
        </Page>
      );
    if (state && decision === "stale-error" && online)
      return (
        <>
          {children}
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8 }}>
            <Text>Couldn't refresh ? </Text>
            <Pressable accessibilityRole="button" onPress={state.retry}><Text style={{ textDecorationLine: "underline" }}>Retry</Text></Pressable>
          </View>
        </>
      );
  }
  return <>{children}</>;
}
