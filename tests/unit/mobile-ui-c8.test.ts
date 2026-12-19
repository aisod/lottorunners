import { describe, expect, it, vi } from "vitest";
vi.mock("../../apps/mobile/src/store", () => ({ useStore: () => ({}) }));
import { completedBusinessJobs } from "../../apps/mobile/src/business";
import type { Job } from "../../apps/mobile/src/data";
import { formatSettledEarnings, loadSettledRunnerEarnings } from "../../apps/mobile/src/settled-earnings";

describe("C8 reporting", () => {
  it("counts only completed business jobs", () => {
    const jobs = ["pending", "in_progress", "cancelled", "completed"].map((status, i) => ({ status, fareNad: (i + 1) * 10 })) as Job[];
    expect(completedBusinessJobs(jobs).reduce((sum, job) => sum + job.fareNad, 0)).toBe(40);
  });
  it("accepts signed refunds and totals and formats money owed", async () => {
    const rpc = (name: string) => Promise.resolve({ error: null, data: name === "my_settled_runner_summary" ? [{ today_nad: -60, week_nad: -60, month_nad: -60, total_nad: -60, settled_jobs: 1 }] : [{ job_id: "j", verified_at: "2026-01-01", gross_nad: -90, runner_nad: -60 }] });
    const result = await loadSettledRunnerEarnings({ rpc });
    expect(result.payments[0].net).toBe(-60);
    expect(formatSettledEarnings(result.summary.total)).toBe("N$ \u221260.00 owed");
  });
});
