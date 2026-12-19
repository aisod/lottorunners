import { describe, expect, it } from "vitest";
import { estimateFare } from "@/lib/services";
import { computeBusinessSpendStats, buildBusinessMonthlySpend } from "@/lib/portal-analytics";
import type { MarketplaceJob } from "@/lib/jobs-types";

describe("A8 web pricing and spend", () => {
  it("keeps cents and does not impose a distance floor", () => {
    expect(estimateFare("ride", 0)).toBe(30);
    expect(estimateFare("ride", 1.234)).toBe(44.81);
  });
  it("counts only completed jobs in business spend", () => {
    const jobs = [
      { status: "completed", estimatedFare: 40, createdAt: Date.now(), serviceType: "ride" },
      { status: "pending", estimatedFare: 100, createdAt: Date.now(), serviceType: "ride" },
      { status: "cancelled", estimatedFare: 200, createdAt: Date.now(), serviceType: "ride" },
    ] as MarketplaceJob[];
    expect(computeBusinessSpendStats(jobs).monthlySpend).toBe(40);
    expect(buildBusinessMonthlySpend(jobs, 1)[0].spend).toBe(40);
  });
});
