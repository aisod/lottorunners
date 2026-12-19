import { describe, expect, it } from "vitest";
import { toUserMessage } from "../../apps/mobile/src/errors";

describe("mobile error messages", () => {
  it.each([
    ["job_not_pending", "This job is no longer available."],
    ["runner_has_active_job", "You already have an active job."],
    ["job_not_yet_available", "This job is not available yet."],
    ["job_taken", "Another runner took this job."],
    ["invalid_transition", "This job has changed. Refresh and try again."],
    ["not_allowed", "You are not allowed to do this."],
    ["fare_changed", "The fare has changed. Review it and try again."],
    [
      "distance_out_of_range",
      "The route distance could not be verified. Check the route and try again.",
    ],
    ["balance_changed", "Your balance has changed. Review it and try again."],
    ["same_pickup_destination", "Choose different pickup and destination locations."],
  ])("maps %s", (code, message) => {
    expect(toUserMessage({ code })).toBe(message);
  });
  it("never exposes raw RLS errors", () => {
    expect(toUserMessage({ code: "42501", message: "row-level security: private detail" })).toBe(
      "You are not allowed to do this.",
    );
    expect(toUserMessage({ message: "unexpected private detail" })).toBe(
      "Something went wrong. Try again.",
    );
  });
  it.each([
    ["Network request failed", "Check your connection and try again."],
    ["request timed out", "The request timed out. Try again."],
    ["JWT expired", "Your session ended. Sign in again."],
    ["Invalid login credentials", "Email or password is incorrect."],
  ])("maps %s", (message, expected) => {
    expect(toUserMessage({ message })).toBe(expected);
  });
});
