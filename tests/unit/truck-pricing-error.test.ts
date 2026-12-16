import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: unknown }) => options,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: {} }),
  Link: "a",
}));
vi.mock("@/lib/customer-store", () => ({
  useCustomerApp: () => ({ truckSizeId: "small", setTruckLabour: vi.fn() }),
}));
vi.mock("@/lib/use-pricing-availability", () => ({ usePricingAvailability: () => "error" }));
import { Route } from "@/routes/customer.truck-size";

it("does not show default truck fares when pricing could not be loaded", () => {
  const html = renderToStaticMarkup(
    createElement((Route as unknown as { component: never }).component),
  );
  expect(html).toContain("Could not load marketplace pricing.");
  expect(html).toContain("Retry</button>");
  expect(html).not.toContain("Base fare: N$");
});
