import { expect, it } from "vitest";
import { rideQuoteForStops } from "@/lib/services";

it("quotes only valid routes using the same fare calculation as booking review", () => {
  const pickup = { label: "Pickup", coord: { lat: -22.56, lng: 17.06 } };
  const destination = { label: "Destination", coord: { lat: -22.58, lng: 17.09 } };
  expect(rideQuoteForStops(pickup, null)).toBeNull();
  const quote = rideQuoteForStops(pickup, destination);
  expect(quote).not.toBeNull();
  expect(quote!.fare).toBe(Math.round(30 + 12 * Math.max(quote!.distanceKm, 0.5)));
  expect(quote!.distanceFee + quote!.baseFare).toBe(quote!.fare);
});
