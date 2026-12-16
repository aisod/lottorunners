import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: unknown }) => options,
  useNavigate: () => vi.fn(),
  Link: "a",
}));
vi.mock("@/lib/customer-store", () => ({
  useCustomerApp: () => ({
    buildEstimate: () => null,
    selectedService: "errand",
    errandCategory: "queue_sitting",
    scheduleMode: "now",
    truckExtraHelpers: 0,
    pickup: { label: "Pickup", coord: { lat: -22.56, lng: 17.06 } },
    destination: null,
  }),
}));
vi.mock("@/components/pricing-availability", () => ({
  PricingAvailabilityMessage: () => null,
}));
vi.mock("@/lib/use-pricing-availability", () => ({ usePricingAvailability: () => "ready" }));

import { Route } from "@/routes/customer.review-schedule";

it("explains why an errand without a destination cannot be confirmed", () => {
  const html = renderToStaticMarkup(
    createElement((Route as unknown as { component: never }).component),
  );
  expect(html).toContain("Add a destination to get an estimate and confirm your booking.");
  expect(html).toMatch(/disabled[^>]*>Confirm/);
});
