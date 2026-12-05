import { afterEach, describe, expect, it } from "vitest";
import { getSupabaseTestConfig, hasSupabaseIntegrationEnv } from "../helpers/env";

const envKeys = [
  "SUPABASE_TEST_URL",
  "SUPABASE_TEST_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_ANON_KEY",
] as const;

const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of envKeys) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("Supabase integration test configuration", () => {
  it("uses only dedicated test project variables", () => {
    process.env.SUPABASE_TEST_URL = "https://test-project.example";
    process.env.SUPABASE_TEST_ANON_KEY = "test-anon-key";
    process.env.VITE_SUPABASE_URL = "https://production-project.example";
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "production-anon-key";

    expect(getSupabaseTestConfig()).toEqual({
      url: "https://test-project.example",
      anonKey: "test-anon-key",
      serviceRole: originalEnv.SUPABASE_SERVICE_ROLE_KEY,
    });
  });

  it("does not enable integration tests from app variables alone", () => {
    delete process.env.SUPABASE_TEST_URL;
    delete process.env.SUPABASE_TEST_ANON_KEY;
    process.env.VITE_SUPABASE_URL = "https://production-project.example";
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "production-anon-key";

    expect(hasSupabaseIntegrationEnv()).toBe(false);
  });
});
