import { describe, expect, it } from "vitest";
import { offlineActionMessage } from "../../apps/mobile/src/network-status";

describe("offline action guard", () => {
  it("blocks an offline action with the specified message", () => {
    expect(offlineActionMessage(false)).toBe("You're offline. Try again when connected.");
  });

  it("allows an online action", () => {
    expect(offlineActionMessage(true)).toBe("");
  });
});
