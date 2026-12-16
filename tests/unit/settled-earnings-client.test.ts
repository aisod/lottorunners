import { expect, it, vi } from "vitest";
import { loadSettledRunnerEarnings } from "../../apps/mobile/src/settled-earnings";

it("returns only the server-provided settlement totals and rows", async () => {
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({
      data: [{ today_nad: 10, week_nad: 20, month_nad: 30, total_nad: 40, settled_jobs: 2 }],
      error: null,
    })
    .mockResolvedValueOnce({
      data: [{ job_id: "job", gross_nad: 15, runner_nad: 10, verified_at: "2026-12-16T08:00:00Z" }],
      error: null,
    });
  const result = await loadSettledRunnerEarnings({ rpc });
  expect(result.summary.today).toBe(10);
  expect(result.summary.average).toBe(20);
  expect(result.payments[0].jobId).toBe("job");
});

it("does not present a zero balance when the settlement query fails", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "failed" } });
  await expect(loadSettledRunnerEarnings({ rpc })).rejects.toThrow(/unavailable/i);
});
