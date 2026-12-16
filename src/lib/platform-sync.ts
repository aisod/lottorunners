import { getDataSyncMode, isLocalDevAuthAllowed, isSupabaseConfigured } from "./supabase/config";
import { subscribeRemoteJobs } from "./supabase/jobs-remote";
import { isSupabaseAuthRateLimited, waitForSupabaseSession } from "./auth/ensure-session";
import { refreshAuthSessionFromProfile } from "./auth-users";
import { restoreSupabaseSession } from "./supabase/profiles-remote";
import { hydrateJobsFromRemote } from "./jobs-service";
import { hydratePlatformPricing } from "./platform-pricing";
import { notifyRunnerAccountChanged } from "./runner-account";
import { getSupabaseClient } from "./supabase/client";

let initialized = false;
let unsubscribeRemote: (() => void) | null = null;
let unsubscribeAuth: (() => void) | null = null;
let pricingRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let hydrateDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleHydrateFromRemote(): void {
  if (hydrateDebounceTimer) clearTimeout(hydrateDebounceTimer);
  hydrateDebounceTimer = setTimeout(() => {
    hydrateDebounceTimer = null;
    void hydrateJobsFromRemote();
  }, 400);
}

/** Pull shared jobs + Supabase session on app load; subscribe to realtime job updates. */
export async function initPlatformSync(): Promise<void> {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  await hydratePlatformPricing();

  if (isSupabaseConfigured()) {
    const client = getSupabaseClient();
    const subscription = client?.auth.onAuthStateChange((event, session) => {
      if (
        session &&
        (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION")
      ) {
        if (pricingRefreshTimer) clearTimeout(pricingRefreshTimer);
        pricingRefreshTimer = setTimeout(() => {
          pricingRefreshTimer = null;
          void hydratePlatformPricing();
        }, 0);
      }
    });
    unsubscribeAuth = subscription ? () => subscription.data.subscription.unsubscribe() : null;
    await restoreSupabaseSession();
    await waitForSupabaseSession(5000);
    if (!isSupabaseAuthRateLimited()) {
      await refreshAuthSessionFromProfile(true);
    }
    notifyRunnerAccountChanged();
    await hydrateJobsFromRemote();
    unsubscribeRemote = subscribeRemoteJobs(scheduleHydrateFromRemote);
    return;
  }

  // Local-only: same-browser tabs sync via BroadcastChannel in jobs-service.
  void getDataSyncMode();

  if (import.meta.env.DEV && isLocalDevAuthAllowed()) {
    const { seedLocalDevUsers } = await import("./dev-seed");
    seedLocalDevUsers(window.localStorage);
  }
}

export function teardownPlatformSync(): void {
  unsubscribeAuth?.();
  unsubscribeAuth = null;
  if (pricingRefreshTimer) clearTimeout(pricingRefreshTimer);
  pricingRefreshTimer = null;
  unsubscribeRemote?.();
  unsubscribeRemote = null;
  if (hydrateDebounceTimer) clearTimeout(hydrateDebounceTimer);
  hydrateDebounceTimer = null;
  initialized = false;
}
