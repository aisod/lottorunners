import { describe, expect, it } from "vitest";
import { customerBookingEntry } from "../../apps/mobile/src/customer-booking-entry";
import type { ServiceType } from "../../apps/mobile/src/data";

describe("mobile Home See prices", () => {
  const pickup = { label: "Pickup", point: { lat: -22.56, lng: 17.06 } };
  const destination = { label: "Destination", point: { lat: -22.58, lng: 17.09 } };

  it.each([
    [null, null, "Choose a pickup and destination."],
    [pickup, null, "Choose a destination."],
    [null, destination, "Choose a pickup."],
  ])("blocks pricing when either stop is missing", (from, to, error) => {
    expect(customerBookingEntry("ride", { pickup: from, destination: to })).toEqual({ error });
  });

  it.each<[ServiceType, string]>([
    ["ride", "/customer/choose-service"],
    ["errand", "/customer/choose-errand-type"],
    ["delivery", "/customer/delivery-request"],
    ["truck", "/customer/truck-size"],
  ])("opens the %s options after both stops are set", (service, path) => {
    expect(customerBookingEntry(service, { pickup, destination })).toEqual({ path });
  });
});
