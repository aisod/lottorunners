import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("rejects an Android preview build with a missing maps key by name", async () => {
  vi.stubEnv("EAS_BUILD", "true");
  vi.stubEnv("EAS_BUILD_PLATFORM", "android");
  vi.stubEnv("EAS_BUILD_PROFILE", "preview");
  vi.stubEnv("GOOGLE_MAPS_ANDROID_KEY", "");
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.stubEnv("EXPO_PUBLIC_API_URL", "");
  await expect(import("../../apps/mobile/app.config")).rejects.toThrow("GOOGLE_MAPS_ANDROID_KEY");
});

it("allows a development profile without a maps key", async () => {
  vi.stubEnv("EAS_BUILD", "true");
  vi.stubEnv("EAS_BUILD_PLATFORM", "android");
  vi.stubEnv("EAS_BUILD_PROFILE", "development");
  vi.stubEnv("GOOGLE_MAPS_ANDROID_KEY", "");
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.stubEnv("EXPO_PUBLIC_API_URL", "");
  await expect(import("../../apps/mobile/app.config")).resolves.toBeDefined();
});
