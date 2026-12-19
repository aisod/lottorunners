import { createRequire } from "node:module";
import { resolve } from "node:path";
import React, { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../apps/mobile/src/quote", () => ({}));
vi.mock("../../apps/mobile/src/ui", () => ({
  Card: ({ children }: { children: ReactNode }) => createElement("section", null, children),
  SectionTitle: ({ children }: { children: ReactNode }) => createElement("h2", null, children),
  ListRow: ({ title, value }: { title: string; value: string }) =>
    createElement("p", null, `${title}: ${value}`),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock(createRequire(resolve("apps/mobile/package.json")).resolve("react-native"));
});

it("shows the same base fare and total as the quote on the customer review", async () => {
  vi.stubGlobal("React", React);
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({}));
  const { FareCard } = await import("../../apps/mobile/src/ui/Fare");
  const quote = { base: 30, distance: 4.664, distanceFee: 46.64, total: 76.64, minimumApplied: false, extra: 0 };
  const markup = renderToStaticMarkup(createElement(FareCard, quote));

  expect(markup).toContain("Base fare: N$ 30.00");
  expect(markup).toContain("Distance · 4.7 km: N$ 46.64");
  expect(markup).toContain("Total: N$ 76.64");
  expect(markup).not.toContain("Platform fee");
});
