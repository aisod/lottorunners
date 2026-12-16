import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("returns runner dashboard actions to the tabbed home", () => {
  for (const path of [
    "apps/mobile/app/runner/active-job.tsx",
    "apps/mobile/app/runner/incoming-job-alert.tsx",
    "apps/mobile/app/runner/onboarding/verification.tsx",
  ]) {
    const source = readFileSync(path, "utf8");
    expect(source).not.toContain('router.replace("/runner/dashboard")');
    expect(source).toContain('router.dismissTo("/")');
  }
});
