import { describe, expect, it } from "vitest";
import { adaptLocalSupabaseUrl } from "@/lib/supabase/config";

describe("adaptLocalSupabaseUrl", () => {
  it("keeps localhost when the page is opened on the laptop", () => {
    expect(adaptLocalSupabaseUrl("http://localhost:54401", "localhost")).toBe(
      "http://localhost:54401",
    );
    expect(adaptLocalSupabaseUrl("http://localhost:54401", "127.0.0.1")).toBe(
      "http://localhost:54401",
    );
  });

  it("follows the page's network address when opened from a phone", () => {
    expect(adaptLocalSupabaseUrl("http://localhost:54401", "192.168.188.176")).toBe(
      "http://192.168.188.176:54401",
    );
    expect(adaptLocalSupabaseUrl("http://127.0.0.1:54401", "10.0.0.5")).toBe(
      "http://10.0.0.5:54401",
    );
  });

  it("never touches a hosted Supabase URL", () => {
    expect(adaptLocalSupabaseUrl("https://abc.supabase.co", "192.168.188.176")).toBe(
      "https://abc.supabase.co",
    );
  });

  it("leaves unparseable values alone", () => {
    expect(adaptLocalSupabaseUrl("not a url", "192.168.188.176")).toBe("not a url");
  });
});
