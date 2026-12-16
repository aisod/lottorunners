import { describe, expect, it } from "vitest";
import { resultsScrollY } from "../../apps/mobile/src/scroll-offset";

describe("scrolling address results above the keyboard", () => {
  it("puts the top of the results a little below the top of the screen", () => {
    expect(resultsScrollY(900)).toBe(900 - 96);
    expect(resultsScrollY(900, 40)).toBe(860);
  });

  it("never scrolls to a negative position when the results are already near the top", () => {
    expect(resultsScrollY(50)).toBe(0);
    expect(resultsScrollY(0)).toBe(0);
  });

  it("ignores a layout that is not measured yet", () => {
    expect(resultsScrollY(Number.NaN)).toBe(0);
    expect(resultsScrollY(-20)).toBe(0);
  });
});
