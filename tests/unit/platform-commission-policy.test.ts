import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchCommissionBps = vi.fn<() => Promise<number | null>>();
const fetchAppConfigValue = vi.fn<(key: string) => Promise<string | null>>();
const upsertAppConfigValue = vi.fn<(key: string, value: string) => Promise<{ ok: true }>>();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseUrl: () => "http://127.0.0.1:1",
  getSupabaseAnonKey: () => "test-anon-key",
}));
vi.mock("@/lib/supabase/app-config-remote", () => ({ fetchAppConfigValue, upsertAppConfigValue }));
vi.mock("@/lib/supabase/platform-policy-remote", () => ({ fetchCommissionBps }));

async function loadPricing() {
  vi.resetModules();
  return import("@/lib/platform-pricing");
}

describe("commission comes from the published business rules", () => {
  beforeEach(() => {
    localStorage.clear();
    fetchCommissionBps.mockReset();
    fetchAppConfigValue.mockReset();
    upsertAppConfigValue.mockReset();
    upsertAppConfigValue.mockResolvedValue({ ok: true });
  });

  it("uses the policy value even when the stored price settings disagree", async () => {
    fetchCommissionBps.mockResolvedValue(2800);
    fetchAppConfigValue.mockResolvedValue(
      JSON.stringify({ platformFeePercent: 50, ride: { baseFare: 31 } }),
    );
    const pricing = await loadPricing();
    await pricing.hydratePlatformPricing();
    expect(pricing.getPlatformFeePercent()).toBe(28);
    expect(pricing.getPlatformPricing().ride.baseFare).toBe(31);
  });

  it("converts basis points with decimals", async () => {
    fetchCommissionBps.mockResolvedValue(2513);
    fetchAppConfigValue.mockResolvedValue(null);
    const pricing = await loadPricing();
    await pricing.hydratePlatformPricing();
    expect(pricing.getPlatformFeePercent()).toBe(25.13);
  });

  it("keeps the previous value when the policy cannot be read", async () => {
    fetchCommissionBps.mockResolvedValue(null);
    fetchAppConfigValue.mockResolvedValue(JSON.stringify({ platformFeePercent: 50 }));
    const pricing = await loadPricing();
    await pricing.hydratePlatformPricing();
    expect(pricing.getPlatformFeePercent()).toBe(33.33);
  });

  it("saves prices with the policy commission, not the one passed in", async () => {
    fetchCommissionBps.mockResolvedValue(2800);
    const pricing = await loadPricing();
    const result = await pricing.savePlatformPricing({
      ...pricing.getPlatformPricing(),
      platformFeePercent: 5,
    });
    expect(result).toEqual({ ok: true });
    const [key, value] = upsertAppConfigValue.mock.calls[0];
    expect(key).toBe("marketplace_pricing");
    expect(JSON.parse(value).platformFeePercent).toBe(28);
    expect(pricing.getPlatformFeePercent()).toBe(28);
  });

  it("refuses to save prices when the commission cannot be confirmed", async () => {
    fetchCommissionBps.mockResolvedValue(null);
    const pricing = await loadPricing();
    const result = await pricing.savePlatformPricing(pricing.getPlatformPricing());
    expect(result).toMatchObject({ ok: false });
    expect(upsertAppConfigValue).not.toHaveBeenCalled();
  });
});
