import { describe, expect, it, vi } from "vitest";

vi.mock("../../apps/mobile/node_modules/react-native/index.js", () => ({}));
vi.mock("../../apps/mobile/src/store", () => ({}));
vi.mock("../../apps/mobile/src/network", () => ({}));
vi.mock("../../apps/mobile/src/ui/Forms", () => ({}));
vi.mock("../../apps/mobile/src/ui/LoadState", () => ({}));

import { screenDataDecision } from "../../apps/mobile/src/components/ScreenData";

describe("screen data state", () => {
  it("blocks the first load and preserves stale content on refresh", () => {
    expect(screenDataDecision(false, true, false)).toBe("first-load");
    expect(screenDataDecision(false, false, true)).toBe("first-load");
    expect(screenDataDecision(true, true, false)).toBe("content");
    expect(screenDataDecision(true, false, true)).toBe("stale-error");
    expect(screenDataDecision(true, false, false)).toBe("content");
  });
});
