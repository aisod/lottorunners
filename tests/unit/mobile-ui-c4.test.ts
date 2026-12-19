import { afterEach, describe, expect, it, vi } from "vitest";
import { checkoutRequest } from "../../apps/mobile/src/checkout-request";
import { toUserMessage } from "../../apps/mobile/src/errors";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("checkout request", () => {
  it("times out after 20 seconds even when fetch never settles", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    const result = checkoutRequest("https://example.invalid", {});
    const assertion = expect(result).rejects.toThrow("timeout");
    await vi.advanceTimersByTimeAsync(20_000);
    await assertion;
  });
  it("maps server codes and never exposes HTML", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, json: async () => ({ error: "fare_changed" }) }).mockResolvedValueOnce({ ok: false, json: async () => { throw Error("<html>private</html>"); } }));
    const first = await checkoutRequest("https://example.invalid", {}).catch((e) => toUserMessage(e));
    const second = await checkoutRequest("https://example.invalid", {}).catch((e) => toUserMessage(e));
    expect(first).toMatch(/fare has changed/i);
    expect(second).toBe("Something went wrong. Try again.");
  });
});
