import { describe, expect, it } from "vitest";
import { NEW_BATCH, type Stop } from "../../apps/mobile/src/data";
import { resolveDispatchAddresses } from "../../apps/mobile/src/dispatch-addresses";

const origin: Stop = { label: "Main depot", point: { lat: -22.56, lng: 17.07 } };
const dropoff: Stop = { label: "West office", point: { lat: -22.57, lng: 17.06 } };

describe("mobile dispatch address selection", () => {
  it("blocks a typed pickup that does not resolve to a saved address or pin", () => {
    const result = resolveDispatchAddresses(
      { ...NEW_BATCH, pickup: "Unresolved origin" },
      [origin],
      true,
    );

    expect(result).toEqual({ error: "Choose a saved pickup address or pin it on the map." });
  });

  it("identifies the unresolved stop without dropping earlier rows", () => {
    const result = resolveDispatchAddresses(
      {
        ...NEW_BATCH,
        pickup: origin.label,
        stops: [
          { address: dropoff.label, notes: "First stop" },
          { address: "Imported address with no pin", notes: "Second stop" },
        ],
      },
      [origin, dropoff],
      true,
    );

    expect(result).toEqual({ error: "Stop 2: Choose a saved address or pin it on the map." });
  });

  it("keeps an empty stop from reaching review", () => {
    const result = resolveDispatchAddresses({ ...NEW_BATCH, pickup: origin.label }, [origin], true);

    expect(result).toEqual({ error: "Enter an address for stop 1 or remove that row." });
  });

  it("resolves saved labels and selected points in order without changing the draft", () => {
    const pinnedStop = { address: " Front gate ", notes: "Ring bell", point: { lat: 0, lng: 0 } };
    const draft = {
      ...NEW_BATCH,
      pickup: " MAIN DEPOT ",
      stops: [{ address: dropoff.label, notes: "Wait here" }, pinnedStop],
    };

    expect(resolveDispatchAddresses(draft, [origin, dropoff], true)).toEqual({
      pickup: origin,
      stops: [dropoff, { label: "Front gate", point: pinnedStop.point }],
    });
    expect(draft.stops[1]).toEqual(pinnedStop);
  });

  it("rejects an invalid selected point", () => {
    const result = resolveDispatchAddresses(
      {
        ...NEW_BATCH,
        pickup: origin.label,
        stops: [{ address: "Invalid pin", notes: "", point: { lat: 91, lng: 17 } }],
      },
      [origin],
      true,
    );

    expect(result).toEqual({ error: "Stop 1: Choose a saved address or pin it on the map." });
  });

  it("only suggests saved addresses on builds without map selection", () => {
    const result = resolveDispatchAddresses(
      { ...NEW_BATCH, pickup: "Unresolved origin" },
      [origin],
      false,
    );

    expect(result).toEqual({ error: "Choose a saved pickup address." });
  });
});
