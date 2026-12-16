import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("mobile help", () => {
  it("shows the existing support email and links business profiles to help", () => {
    const help = readFileSync("apps/mobile/app/help.tsx", "utf8");
    const business = readFileSync("apps/mobile/app/business/settings.tsx", "utf8");
    expect(help).toContain("support@lottoerunners.com");
    expect(help).toContain("mailto:");
    expect(business).toContain('router.push("/help")');
  });
});
