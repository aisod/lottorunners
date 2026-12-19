import { describe, expect, it, vi } from "vitest";
vi.mock("../../apps/mobile/src/store", () => ({ useStore: vi.fn() }));
import { bookingQuote } from "../../apps/mobile/src/quote";
import { EMPTY_DETAILS } from "../../apps/mobile/src/data";

const rates = { ride: [30, 12], errand: [25, 8], delivery: [20, 10], truck: [100, 10] };
const point = { label: "A", point: { lat: 0, lng: 0 } };
const stops = { pickup: point, destination: point };
describe("mobile minimum fare preview", () => {
  it("does not charge distance at zero distance", () => {
    const quote = bookingQuote("ride", stops, EMPTY_DETAILS, 100, rates, 80);
    expect(quote.total).toBe(30);
    expect(quote.distanceFee).toBe(0);
  });
  it.each([["personal_shopper", 80], ["delivery", 45], ["queue_sitting", 70]] as const)("applies %s minimum", (category, minimum) => {
    const quote = bookingQuote("errand", stops, { ...EMPTY_DETAILS, duration: "0" }, 100, rates, 80, category);
    expect(quote.total).toBe(minimum);
    expect(quote.minimumApplied).toBe(true);
  });
  it("charges actual distance beyond the minimum", () => {
    const quote = bookingQuote("errand", { pickup: point, destination: { label: "B", point: { lat: 0, lng: 0.1 } } }, EMPTY_DETAILS, 100, rates, 80, "delivery");
    expect(quote.total).toBeGreaterThan(45);
    expect(quote.minimumApplied).toBe(false);
  });
});
