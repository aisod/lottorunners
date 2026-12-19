import type { BookingDetails, ServiceType, Stops } from "./data";
import { useStore } from "./store";

export function useBookingQuote(service: ServiceType | null, stops?: Stops) {
  const s = useStore();
  const route = stops ?? s.stops;
  return {
    ...bookingQuote(service, route, s.details, s.truck.base, s.rates, s.helperFee, s.errand.id),
    hasRoute: Boolean(route.pickup && route.destination),
  };
}
export function bookingQuote(
  service: ServiceType | null,
  stops: Stops,
  details: BookingDetails,
  truckBase: number,
  pricing: Record<ServiceType, number[]>,
  helperFee: number,
  errandId?: string,
) {
  const rad = Math.PI / 180;
  const a = stops.pickup?.point,
    b = stops.destination?.point;
  const distance =
    a && b
      ? 12742 *
        Math.asin(
          Math.sqrt(
            Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
              Math.cos(a.lat * rad) *
                Math.cos(b.lat * rad) *
                Math.sin(((b.lng - a.lng) * rad) / 2) ** 2,
          ),
        )
      : 0;
  const km = distance;
  let base = service === "truck" ? truckBase + helperFee * details.helpers : pricing[service ?? "errand"][0];
  let perKm = pricing[service ?? "errand"][1];
  let minimum = base;
  let extra = 0;
  if (service === "errand" && errandId === "personal_shopper") {
    base = 60; perKm = 8; minimum = 80;
    extra = Math.min(200, Math.max(0, Number(details.budget) || 0) * 0.1);
  } else if (service === "errand" && errandId === "delivery") {
    base = 30; perKm = 10; minimum = 45;
  } else if (service === "errand" && errandId === "queue_sitting") {
    base = 50; perKm = 4; minimum = 70;
    extra = Math.max(0, Number(details.duration) || 0) / 30 * 25;
  }
  const calculated = base + km * perKm + extra;
  const minimumApplied = calculated < minimum;
  const total = Math.round(Math.max(minimum, calculated) * 100) / 100;
  return { distance, base, total, distanceFee: Math.round(km * perKm * 100) / 100, minimumApplied, extra };
}
