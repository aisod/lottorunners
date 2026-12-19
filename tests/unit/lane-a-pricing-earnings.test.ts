import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateErrandPrice } from "@/lib/errand-categories";

vi.mock("@/lib/jobs-service", () => ({
  getCurrentRunnerId: () => "runner@example.test",
  listJobsForRunner: () => [
    { status: "completed", estimatedFare: 100, completedAt: new Date(2026, 11, 13, 12).getTime() },
    { status: "completed", estimatedFare: 100, completedAt: new Date(2026, 11, 14, 12).getTime() },
  ],
}));
vi.mock("@/lib/platform-pricing", () => ({ getPlatformFeePercent: () => 0 }));

import { getRunnerEarningsSummary } from "@/lib/runner-earnings";

afterEach(() => vi.useRealTimers());

describe("lane A pricing and earnings", () => {
  it("keeps cents and applies the errand minimum without a distance floor", () => {
    expect(estimateErrandPrice("personal_shopper", 2.13).amount).toBe(80);
    expect(estimateErrandPrice("delivery", 2.123).amount).toBe(51.23);
    expect(estimateErrandPrice("documents", 0).amount).toBe(160);
  });

  it("starts the earnings week on Monday", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 14, 15));
    expect(getRunnerEarningsSummary().week).toBe(100);
  });
});
