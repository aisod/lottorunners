import { describe, expect, it } from "vitest";

import { isOnline } from "../../apps/mobile/src/network-status";

describe("network status", () => {
  it("requires a connection and no known internet failure", () => {
    expect(isOnline(true, true)).toBe(true);
    expect(isOnline(true, null)).toBe(true);
    expect(isOnline(true, false)).toBe(false);
    expect(isOnline(false, true)).toBe(false);
    expect(isOnline(null, null)).toBe(false);
  });
});
