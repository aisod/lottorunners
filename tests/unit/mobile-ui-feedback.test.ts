import { describe, expect, it } from "vitest";
import { toastDuration } from "../../apps/mobile/src/ui/feedback/toast-logic";

describe("toast duration", () => {
  it("keeps errors visible longer than success and info", () => {
    expect(toastDuration("success")).toBe(3000);
    expect(toastDuration("info")).toBe(3000);
    expect(toastDuration("error")).toBe(5000);
  });
});
