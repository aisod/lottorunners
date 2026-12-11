import type { BookingDetails, Errand, ServiceType, Stops } from "./data";
export function bookingQuote(
  service: ServiceType | null,
  stops: Stops,
  errand: Errand,
  details: BookingDetails,
  truckBase: number,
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
    service === "truck"
      ? truckBase + 80 * details.helpers
      : service === "ride"
        ? 30
        : service === "delivery"
          ? 20
          : 25;
  const rates = {
    personal_shopper: [60, 8, 80],
    queue_sitting: [50, 4, 70],
    documents: [150, 8, 160],
    pharmacy_runs: [55, 9, 65],
    special_runs: [80, 8, 90],
  };
  const [start, rate, min] = rates[errand.id];
  const extra =
    errand.id === "personal_shopper"
      ? Math.min(Number(details.budget) * 0.1, 200)
      : errand.id === "queue_sitting"
        ? 25 * Math.max(1, Math.ceil(Number(details.duration) / 30))
        : 0;
  const total =
    service === "errand"
      ? Math.max(min, Math.round((start + rate * km + extra) / 5) * 5)
      : Math.round(base + km * (service === "truck" ? 22 : service === "ride" ? 12 : 10));
  return { distance, base, total, distanceFee: Math.max(0, total - base - 5) };
}
