import { describe, expect, it } from "vitest";
import { scheduleDates, scheduleTimes } from "../../apps/mobile/src/schedule-options";

describe("booking schedule options", () => {
  it("offers local dates across month and year boundaries", () => {
    expect(scheduleDates(new Date(2026, 11, 30), 0, 4)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
  it("offers half-hour times throughout the day", () => {
    expect(scheduleTimes()).toHaveLength(48);
    expect(scheduleTimes()[0]).toBe("00:00");
    expect(scheduleTimes()[47]).toBe("23:30");
  });
});
