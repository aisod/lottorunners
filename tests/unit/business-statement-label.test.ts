import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("calls business billing documents statements in the web interface", () => {
  const source = readFileSync("src/routes/business.invoicing.tsx", "utf8");
  expect(source).toContain("Verified statements");
  expect(source).not.toContain("Verified invoices");
});
