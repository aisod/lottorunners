import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("does not present estimated fares as confirmed admin revenue", () => {
  for (const name of ["admin.overview", "admin.settings"]) {
    const source = readFileSync(`src/routes/${name}.tsx`, "utf8");
    expect(source).not.toContain("stats.revenueToday");
    expect(source).toContain("Confirmed revenue unavailable");
  }
});

it("identifies completed-fare analytics as estimates rather than payments", () => {
  for (const name of ["admin.payments", "admin.analytics"]) {
    const source = readFileSync(`src/routes/${name}.tsx`, "utf8");
    expect(source).toContain("Estimates only");
    expect(source).not.toContain('label="Revenue (month)"');
    expect(source).not.toContain('label="Revenue (MTD)"');
  }
});

it("identifies web runner totals as estimates pending confirmed payments", () => {
  for (const name of ["runner.dashboard", "runner.earnings"]) {
    const source = readFileSync(`src/routes/${name}.tsx`, "utf8");
    expect(source).toContain("Estimates only");
    expect(source).toContain("Confirmed earnings are unavailable");
  }
});
