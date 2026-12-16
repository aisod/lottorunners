import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: unknown }) => options,
  useNavigate: () => vi.fn(),
  Link: "a",
}));
vi.mock("@/lib/use-pricing-availability", () => ({ usePricingAvailability: () => "error" }));
vi.mock("@/components/address-search-input", () => ({ AddressSearchInput: () => null }));
import { Route } from "@/routes/business.bulk-request";

it("does not show default business fares when pricing could not be loaded", () => {
  const html = renderToStaticMarkup(
    createElement((Route as unknown as { component: never }).component),
  );
  expect(html).toContain("Could not load marketplace pricing.");
  expect(html).toContain("Estimate unavailable");
  expect(html).not.toContain("N$ 20.00");
});
