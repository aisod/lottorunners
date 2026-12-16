import type { BatchDraft, MapPoint, Stop } from "./data";
import { formatBatchRowErrors, parseBusinessStops } from "./business-batch";

type DispatchAddresses = { pickup: Stop; stops: Stop[] };

function resolveAddress(address: string, point: MapPoint | undefined, places: readonly Stop[]) {
  const label = address.trim();
  if (!label) return undefined;

  const selected = point
    ? { label, point }
    : places.find((place) => place.label.trim().toLowerCase() === label.toLowerCase());
  if (!selected) return undefined;

  const { lat, lng } = selected.point;
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180)
    return undefined;
  return { label: selected.label, point: selected.point };
}

export function resolveDispatchAddresses(
  draft: Pick<BatchDraft, "pickup" | "pickupPoint" | "stops">,
  places: readonly Stop[],
  canPin: boolean,
): DispatchAddresses | { error: string } {
  if (!draft.pickup.trim()) return { error: "Enter a pickup origin." };

  const pickup = resolveAddress(draft.pickup, draft.pickupPoint, places);
  if (!pickup)
    return {
      error: canPin
        ? "Choose a saved pickup address or pin it on the map."
        : "Choose a saved pickup address.",
    };
  const rows = parseBusinessStops(draft.stops);
  const firstError = rows.errors[0];
  if (firstError) {
    if (!draft.stops.length) return { error: "Add at least one dispatch stop." };
    const empty = draft.stops[firstError.row - 1];
    if (empty && empty.row === undefined && !empty.address.trim()) {
      return { error: `Enter an address for stop ${firstError.row} or remove that row.` };
    }
    return { error: formatBatchRowErrors(rows.errors) };
  }

  const stops: Stop[] = [];
  for (const [index, row] of rows.stops.entries()) {
    const stop = resolveAddress(row.address, row.point, places);
    if (!stop) {
      const hint = canPin
        ? "Choose a saved address or pin it on the map."
        : "Choose a saved address.";
      return {
        error:
          draft.stops[index].row === undefined
            ? `Stop ${row.row}: ${hint}`
            : formatBatchRowErrors([{ row: row.row, message: hint }]),
      };
    }
    stops.push(stop);
  }

  return { pickup, stops };
}
