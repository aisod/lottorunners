import { beforeEach, describe, expect, it, vi } from "vitest";

// Keep this test fully offline: no Supabase calls, regardless of local env files.
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => false,
  getSupabaseUrl: () => undefined,
  getSupabaseAnonKey: () => undefined,
}));
vi.mock("@/lib/supabase/app-config-remote", () => ({
  fetchAppConfigValue: vi.fn(async () => null),
  upsertAppConfigValue: vi.fn(async () => ({ ok: true })),
}));

async function loadModules() {
  vi.resetModules();
  const pricing = await import("@/lib/platform-pricing");
  const analytics = await import("@/lib/portal-analytics");
  return { pricing, analytics };
}

describe("platform commission default (33.33%)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to 33.33% when no admin config is saved", async () => {
    const { pricing } = await loadModules();
    expect(pricing.getPlatformFeePercent()).toBe(33.33);
  });

  it("splits a N$100 job into 33.33 platform fee and 66.67 runner net", async () => {
    const { analytics } = await loadModules();
    expect(analytics.platformFee(100)).toBe(33.33);
    expect(analytics.runnerNet(100)).toBe(66.67);
  });

  it("keeps the default when a cached config has no platformFeePercent", async () => {
    const { pricing } = await loadModules();
    localStorage.setItem("lr-marketplace-pricing-v1", JSON.stringify({ truckLabourFee: 200 }));
    await pricing.hydratePlatformPricing();
    expect(pricing.getPlatformFeePercent()).toBe(33.33);
    expect(pricing.getTruckLabourFeeNad()).toBe(200);
  });

  it("ignores a commission typed into the price settings", async () => {
    const { pricing, analytics } = await loadModules();
    const result = await pricing.savePlatformPricing({
      ...pricing.getPlatformPricing(),
      platformFeePercent: 20,
    });
    expect(result).toEqual({ ok: true });
    expect(pricing.getPlatformFeePercent()).toBe(33.33);
    expect(analytics.platformFee(100)).toBe(33.33);
    expect(analytics.runnerNet(100)).toBe(66.67);
  });

  it("ignores a commission found in the local cache", async () => {
    const { pricing } = await loadModules();
    localStorage.setItem(
      "lr-marketplace-pricing-v1",
      JSON.stringify({ platformFeePercent: 12.5, truckLabourFee: 210 }),
    );
    await pricing.hydratePlatformPricing();
    expect(pricing.getPlatformFeePercent()).toBe(33.33);
    expect(pricing.getTruckLabourFeeNad()).toBe(210);
  });
});
