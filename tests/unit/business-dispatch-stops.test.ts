import { describe, expect, it } from "vitest";
import type { Job } from "../../apps/mobile/src/data";
import { dispatchStops } from "../../apps/mobile/src/dispatch-stops";

const job = (extra: Partial<Job>) => ({ id: "batch-1", batch: "Imported batch", ...extra }) as Job;

describe("stops listed on a business dispatch detail", () => {
  it("lists every stop in order with its notes", () => {
    const stops = dispatchStops(
      job({
        dropoffs: ["Maerua Mall Windhoek", "Klein Windhoek Pioneers Park"],
        stopNotes: ["front desk", "gate 2"],
      }),
    );
    expect(stops).toEqual([
      { number: 1, address: "Maerua Mall Windhoek", notes: "front desk" },
      { number: 2, address: "Klein Windhoek Pioneers Park", notes: "gate 2" },
    ]);
  });

  it("leaves notes empty when a stop has none and tolerates missing notes", () => {
    expect(
      dispatchStops(job({ dropoffs: ["A", "B"], stopNotes: ["", undefined as never] })),
    ).toEqual([
      { number: 1, address: "A", notes: "" },
      { number: 2, address: "B", notes: "" },
    ]);
    expect(dispatchStops(job({ dropoffs: ["A"] }))).toEqual([
      { number: 1, address: "A", notes: "" },
    ]);
  });

  it("returns no stops for a job without a stop list", () => {
    expect(dispatchStops(job({}))).toEqual([]);
  });
});
