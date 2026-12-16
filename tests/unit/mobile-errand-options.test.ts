import { expect, it } from "vitest";
import { ERRANDS, isShoppingErrand } from "../../apps/mobile/src/data";

it("includes licence-disc and elderly-assistance errand choices", () => {
  expect(ERRANDS.map((errand) => errand.id)).toEqual(
    expect.arrayContaining(["licence_disc", "elderly_assistance"]),
  );
});

it("only asks for a shop preference for shopping or pharmacy errands", () => {
  expect(isShoppingErrand("personal_shopper")).toBe(true);
  expect(isShoppingErrand("pharmacy_runs")).toBe(true);
  expect(isShoppingErrand("elderly_assistance")).toBe(false);
  expect(isShoppingErrand("licence_disc")).toBe(false);
  expect(isShoppingErrand("queue_sitting")).toBe(false);
});
