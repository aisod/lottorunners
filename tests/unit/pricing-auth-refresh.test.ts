import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pricing: vi.fn(async () => {}),
  authChange: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getDataSyncMode: () => "remote",
  isLocalDevAuthAllowed: () => false,
}));
vi.mock("@/lib/platform-pricing", () => ({ hydratePlatformPricing: mocks.pricing }));
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClient: () => ({ auth: { onAuthStateChange: mocks.authChange } }),
}));
vi.mock("@/lib/supabase/jobs-remote", () => ({ subscribeRemoteJobs: () => () => {} }));
vi.mock("@/lib/auth/ensure-session", () => ({
  isSupabaseAuthRateLimited: () => false,
  waitForSupabaseSession: async () => null,
}));
vi.mock("@/lib/auth-users", () => ({ refreshAuthSessionFromProfile: async () => {} }));
vi.mock("@/lib/supabase/profiles-remote", () => ({ restoreSupabaseSession: async () => {} }));
vi.mock("@/lib/jobs-service", () => ({ hydrateJobsFromRemote: async () => {} }));
vi.mock("@/lib/runner-account", () => ({ notifyRunnerAccountChanged: () => {} }));

afterEach(() => vi.useRealTimers());

it("refreshes pricing after sign-in and unsubscribes on teardown", async () => {
  vi.useFakeTimers();
  let onChange: (event: string, session: unknown) => void = () => {};
  mocks.authChange.mockImplementation((callback) => {
    onChange = callback;
    return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
  });
  const { initPlatformSync, teardownPlatformSync } = await import("@/lib/platform-sync");
  await initPlatformSync();
  const before = mocks.pricing.mock.calls.length;
  onChange("SIGNED_IN", { user: { id: "synthetic" } });
  await vi.runAllTimersAsync();
  expect(mocks.pricing).toHaveBeenCalledTimes(before + 1);
  teardownPlatformSync();
  expect(mocks.unsubscribe).toHaveBeenCalledOnce();
});
