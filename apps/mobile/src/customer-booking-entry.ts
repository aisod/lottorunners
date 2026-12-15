import type { ServiceType, Stops } from "./data";

const customerBookingPaths = {
  errand: "/customer/choose-errand-type",
  ride: "/customer/choose-service",
  delivery: "/customer/delivery-request",
  truck: "/customer/truck-size",
} as const satisfies Record<ServiceType, string>;

export function customerBookingEntry(service: ServiceType, { pickup, destination }: Stops) {
  if (!pickup && !destination) return { error: "Choose a pickup and destination." };
  if (!pickup) return { error: "Choose a pickup." };
  if (!destination) return { error: "Choose a destination." };
  return { path: customerBookingPaths[service] };
}
