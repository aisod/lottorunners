import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("does not display unverified job estimates as runner earnings", () => {
  for (const name of ["dashboard", "earnings"]) {
    const source = readFileSync(`apps/mobile/app/runner/${name}.tsx`, "utf8");
    expect(source).not.toContain("earnings(s.runnerCompleted");
    expect(source).toContain("Confirmed earnings are unavailable");
  }
  const history = readFileSync("apps/mobile/app/runner/activity-history.tsx", "utf8");
  expect(history).not.toContain("Runner pay ·");
});
