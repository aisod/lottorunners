import { expect, it } from "vitest";
import { HOME_LOCATION, PLACES } from "../../apps/mobile/src/mock";

it("labels the sample pickup as an example rather than a verified street address", () => {
  expect(HOME_LOCATION.address).toContain("Example");
  expect(PLACES[0].label).toBe(HOME_LOCATION.address);
});
