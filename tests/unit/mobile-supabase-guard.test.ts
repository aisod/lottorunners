import { describe, expect, it } from "vitest";
import { checkSupabaseTarget } from "../../scripts/mobile/supabase-guard";

describe("checkSupabaseTarget", () => {
  it.each([
    "http://localhost:54321",
    "localhost",
    "http://127.0.0.1:54401",
    "http://[::1]:54321",
    "http://api.localhost:54321",
    "http://192.168.1.5:54321",
    "http://10.0.0.2:54321",
    "http://172.20.1.1:54321",
    "http://169.254.10.1:54321",
    "http://100.122.154.54:54321",
  ])("allows local or private host %s", (url) => {
    expect(checkSupabaseTarget({ VITE_SUPABASE_URL: url }).ok).toBe(true);
  });

  it.each([
    ["https://abc.supabase.co", "abc.supabase.co"],
    ["https://example.com", "example.com"],
    ["http://172.32.0.1:54321", "172.32.0.1"],
    ["http://100.128.0.1:54321", "100.128.0.1"],
    ["http://8.8.8.8", "8.8.8.8"],
    ["not a url at all", "not a url"],
  ])("refuses %s without leaking the host", (url, host) => {
    const result = checkSupabaseTarget({ VITE_SUPABASE_URL: url });
    expect(result.ok).toBe(false);
    expect(result.reason).not.toContain(host);
    expect(result.reason).not.toContain(url);
  });

  it("names the public-host category", () => {
    const result = checkSupabaseTarget({ VITE_SUPABASE_URL: "https://abc.supabase.co" });
    expect(result.reason).toBe("VITE_SUPABASE_URL: Supabase URL is a public host");
  });

  it("does not let VITE_ALLOW_LOCAL_DEV override a production URL", () => {
    const result = checkSupabaseTarget({
      VITE_SUPABASE_URL: "https://abc.supabase.co",
      VITE_ALLOW_LOCAL_DEV: "true",
    });
    expect(result.ok).toBe(false);
  });

  it.each(["true", "1"])("allows no URL when VITE_ALLOW_LOCAL_DEV=%s", (flag) => {
    expect(checkSupabaseTarget({ VITE_ALLOW_LOCAL_DEV: flag }).ok).toBe(true);
    expect(checkSupabaseTarget({ VITE_SUPABASE_URL: "", VITE_ALLOW_LOCAL_DEV: flag }).ok).toBe(
      true,
    );
  });

  it("refuses no URL without browser-only local mode", () => {
    expect(checkSupabaseTarget({}).ok).toBe(false);
    expect(checkSupabaseTarget({ VITE_ALLOW_LOCAL_DEV: "false" }).ok).toBe(false);
  });

  it("never includes a hostname in the reason for allowed hosts either", () => {
    const result = checkSupabaseTarget({ VITE_SUPABASE_URL: "http://192.168.1.5:54321" });
    expect(result.reason).not.toContain("192.168.1.5");
  });

  it("refuses a production server-side SUPABASE_URL behind a local VITE_SUPABASE_URL", () => {
    const result = checkSupabaseTarget({
      VITE_SUPABASE_URL: "http://127.0.0.1:54401",
      SUPABASE_URL: "https://abc.supabase.co",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("SUPABASE_URL");
    expect(result.reason).not.toContain("abc.supabase.co");
  });

  it("checks SUPABASE_URL even when VITE_SUPABASE_URL is unset", () => {
    expect(
      checkSupabaseTarget({ SUPABASE_URL: "https://abc.supabase.co", VITE_ALLOW_LOCAL_DEV: "true" })
        .ok,
    ).toBe(false);
    expect(checkSupabaseTarget({ SUPABASE_URL: "http://localhost:54401" }).ok).toBe(true);
  });

  it("allows both URLs when both are local", () => {
    const result = checkSupabaseTarget({
      VITE_SUPABASE_URL: "http://127.0.0.1:54401",
      SUPABASE_URL: "http://localhost:54401",
    });
    expect(result.ok).toBe(true);
  });
});
