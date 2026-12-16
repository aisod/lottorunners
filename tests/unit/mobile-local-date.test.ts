import { expect, it } from "vitest";
import { formatLocalDate } from "../../apps/mobile/src/format-date";

it("shows day, month and year for Namibian dates", () => {
  expect(formatLocalDate(new Date(2026, 11, 16))).toBe("16/12/2026");
  expect(formatLocalDate(new Date(2026, 0, 2))).toBe("02/01/2026");
});
