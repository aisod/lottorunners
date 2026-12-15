import { afterEach, expect, it, vi } from "vitest";
import { getSupabaseClient } from "../../src/lib/supabase/client";
import { markSupabaseAuthRateLimited } from "../../src/lib/auth/ensure-session";

vi.mock("../../src/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseUrl: () => "https://example.invalid",
  getSupabaseAnonKey: () => "",
}));
vi.mock("../../src/lib/auth/ensure-session", () => ({ markSupabaseAuthRateLimited: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _value: string, options: { global: { fetch: typeof fetch } }) =>
    options.global,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("handles URL, Request and string inputs when tracking auth rate limits", async () => {
  const client = getSupabaseClient() as unknown as { fetch: typeof fetch };
  const url = new URL("https://example.invalid/auth/v1/token");
  const limited = new Response(null, { status: 429 });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(limited));
  for (const input of [url, new Request(url.href), url.href]) {
    expect(await client.fetch(input)).toBe(limited);
  }
  await client.fetch(new URL("https://example.invalid/rest/v1/jobs"));
  expect(markSupabaseAuthRateLimited).toHaveBeenCalledTimes(3);
});
