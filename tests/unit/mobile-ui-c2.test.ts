import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const files = ["app/booking-chat.tsx", "app/customer/subscription-packages.tsx", "app/customer/tracking-runner.tsx", "app/customer/travel.tsx", "app/runner/active-job.tsx", ...["AccountActions", "AccountDeletion", "CancelBooking", "SavedPlaces"].map((name) => `src/components/${name}.tsx`)];
describe("C2 mobile feedback", () => {
  it.each(files)("replaces native alerts in %s", (file) => {
    const source = readFileSync(`apps/mobile/${file}`, "utf8");
    expect(source).not.toMatch(/Alert\.alert|import\s*\{[^}]*\bAlert\b/);
    expect(source).toContain("promptView");
  });
  it("offers police, runner and trip sharing from SOS", () => {
    const source = readFileSync("apps/mobile/app/customer/tracking-runner.tsx", "utf8");
    expect(source).toContain("tel:10111");
    expect(source).toContain("Call runner");
    expect(source).toContain("Share trip details");
  });
});
