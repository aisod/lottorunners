import { describe, expect, it } from "vitest";
import { acceptErrorMessage } from "../../apps/mobile/src/errors";
describe("accept errors", () => {
  it.each([["network offline", "Check your connection and try again."], ["runner_has_active_job", "You already have an active job."], ["job_taken", "Another runner took this job."], ["job_not_pending", "Another runner took this job."], ["unknown", "Something went wrong. Try again."]])("maps %s", (message, expected) => expect(acceptErrorMessage({ message })).toBe(expected));
  it("includes the scheduled time", () => { const at = 1800000000000; expect(acceptErrorMessage({ message: "job_not_yet_available" }, at)).toContain(new Date(at).toLocaleString()); });
});
