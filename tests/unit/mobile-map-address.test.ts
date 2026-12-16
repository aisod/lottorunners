import { expect, it } from "vitest";
import { namedMapStop } from "../../apps/mobile/src/map-address";
import { readFileSync } from "node:fs";

it("requires a readable address while preserving the chosen map point", () => {
  const point = { lat: -22.56, lng: 17.06 };
  expect(namedMapStop(point, "  ")).toBeNull();
  expect(namedMapStop(point, "  Independence Avenue  ")).toEqual({
    label: "Independence Avenue",
    point,
  });
});

it("asks for a business address when choosing an unnamed map point", () => {
  const source = readFileSync("apps/mobile/src/components/BusinessAddress.tsx", "utf8");
  expect(source).toContain("MapAddressPrompt");
  expect(source).not.toContain("position.lat.toFixed");
});
