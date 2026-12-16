import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("identifies which settings the page-level save button saves", () => {
  const source = readFileSync("src/routes/admin.settings.tsx", "utf8");
  expect(source).toContain("Save security settings");
  expect(source).not.toContain('"Save settings"');
});
