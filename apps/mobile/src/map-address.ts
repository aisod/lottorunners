import type { MapPoint, Stop } from "./data";

export function namedMapStop(point: MapPoint, address: string): Stop | null {
  const label = address.trim();
  return label ? { label, point } : null;
}
