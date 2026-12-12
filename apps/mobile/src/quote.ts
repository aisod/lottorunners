import type { BookingDetails, ServiceType, Stops } from "./data";
import { useStore } from "./store";

export function useBookingQuote(service: ServiceType | null, stops?: Stops) {
  const s = useStore();
  return bookingQuote(service, stops ?? s.stops, s.details, s.truck.base, s.rates, s.helperFee);
}
export function bookingQuote(
  service: ServiceType | null,
  stops: Stops,
  details: BookingDetails,
  truckBase: number,
  pricing: Record<ServiceType, number[]>,
  helperFee: number,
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
  const km = Math.max(0.5, distance);
  const base =
    service === "truck" ? truckBase + helperFee * details.helpers : pricing[service ?? "errand"][0];
  const total = Math.round((base + km * pricing[service ?? "errand"][1]) * 100) / 100;
  return { distance, base, total, distanceFee: Math.max(0, total - base) };
}
