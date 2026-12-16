import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("@/lib/use-pricing-availability", () => ({ usePricingAvailability: () => "error" }));
vi.mock("@/lib/customer-store", () => ({
  useCustomerApp: () => ({
    selectedService: "ride",
    pickup: { label: "A" },
    destination: { label: "B" },
    buildEstimate: () => ({ fare: 50, distanceKm: 2 }),
  }),
}));
import { FareEstimate } from "@/components/fare-estimate";

it("does not show a fare estimate when pricing cannot be read", () => {
  const html = renderToStaticMarkup(createElement(FareEstimate));
  expect(html).toContain("Could not load marketplace pricing.");
  expect(html).not.toContain("N$ 50.00");
});
