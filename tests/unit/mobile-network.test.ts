import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-community/netinfo", () => ({ default: {} }));
vi.mock("react-native", () => ({}));

import { isOnline } from "../../apps/mobile/src/network";

describe("network status", () => {
  it("requires a connection and no known internet failure", () => {
    expect(isOnline(true, true)).toBe(true);
    expect(isOnline(true, null)).toBe(true);
    expect(isOnline(true, false)).toBe(false);
    expect(isOnline(false, true)).toBe(false);
    expect(isOnline(null, null)).toBe(false);
  });
});
