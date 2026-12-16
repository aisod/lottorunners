import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PricingAvailabilityMessage } from "@/components/pricing-availability";

it("shows an error and a retry control when pricing cannot be loaded", () => {
  const html = renderToStaticMarkup(createElement(PricingAvailabilityMessage, { state: "error" }));
  expect(html).toContain("Could not load marketplace pricing.");
  expect(html).toContain("Retry</button>");
});
