import { describe, expect, it } from "vitest";
import { submitBooking } from "../../apps/mobile/src/booking-submit";

describe("booking retry", () => {
  it("keeps the same client id after a failed create", async () => {
    const ids: unknown[] = [];
    let attempts = 0;
    const rpc = async (name: string, payload: Record<string, unknown>) => {
      ids.push(payload.id);
      if (name === "quote_marketplace_job") return { data: { estimatedFare: 50 }, error: null };
      if (++attempts === 1) return { data: null, error: new Error("network") };
      return { data: payload, error: null };
    };
    const payload = { id: "job-1", estimatedFare: 50 };
    await expect(submitBooking(rpc, payload)).rejects.toThrow("network");
    await expect(submitBooking(rpc, payload)).resolves.toEqual(payload);
    expect(ids).toEqual(["job-1", "job-1", "job-1", "job-1"]);
  });
});
