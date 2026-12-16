import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("lets page gestures pass through the runner dashboard map", () => {
  const source = readFileSync("apps/mobile/app/runner/dashboard.tsx", "utf8");
  expect(source).toMatch(/<View pointerEvents="none">\s*<Map center=\{s\.home\.point\}/);
});
