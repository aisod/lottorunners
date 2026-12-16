import { beforeEach, expect, it, vi } from "vitest";

const fetchPricing = vi.hoisted(() => vi.fn<() => Promise<string | null>>());
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/app-config-remote", () => ({
  fetchAppConfigValue: fetchPricing,
  upsertAppConfigValue: vi.fn(),
}));
vi.mock("@/lib/supabase/platform-policy-remote", () => ({ fetchCommissionBps: async () => null }));

beforeEach(() => {
  vi.resetModules();
  fetchPricing.mockReset();
  localStorage.clear();
});

it("reports a pricing read failure and recovers after retry", async () => {
  const pricing = await import("@/lib/platform-pricing");
  fetchPricing.mockResolvedValueOnce(null).mockResolvedValueOnce(
    JSON.stringify({
      ...pricing.getPlatformPricing(),
      ride: { baseFare: 42, perKm: 12, etaMin: 5 },
    }),
  );
  await pricing.hydratePlatformPricing();
  expect(pricing.getPricingLoadState()).toBe("error");
  await pricing.hydratePlatformPricing();
  expect(pricing.getPricingLoadState()).toBe("ready");
  expect(pricing.getPlatformPricing().ride.baseFare).toBe(42);
});

it("does not mark incomplete remote fares as ready", async () => {
  fetchPricing.mockResolvedValueOnce(JSON.stringify({ ride: { baseFare: 42 } }));
  const pricing = await import("@/lib/platform-pricing");
  await pricing.hydratePlatformPricing();
  expect(pricing.getPricingLoadState()).toBe("error");
});

it("reports malformed pricing and a rejected request as errors", async () => {
  fetchPricing.mockResolvedValueOnce("not json").mockRejectedValueOnce(new Error("offline"));
  const pricing = await import("@/lib/platform-pricing");
  await pricing.hydratePlatformPricing();
  expect(pricing.getPricingLoadState()).toBe("error");
  await pricing.hydratePlatformPricing();
  expect(pricing.getPricingLoadState()).toBe("error");
});
