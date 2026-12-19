import { describe, expect, it, vi } from "vitest";
import { debounce, pageCursor } from "../../apps/mobile/src/list-utils";

describe("list helpers", () => {
  it("uses the final timestamp and id only for a full page", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ id: String(i), updated_at: "2026-01-01" }));
    expect(pageCursor(rows)).toEqual({ id: "19", updated_at: "2026-01-01" });
    expect(pageCursor(rows.slice(0, 19))).toBeNull();
  });
  it("coalesces events and cancels pending work", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const refresh = debounce(fn, 300);
    refresh(); refresh();
    vi.advanceTimersByTime(299);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    refresh(); refresh.cancel();
    vi.runAllTimers();
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
