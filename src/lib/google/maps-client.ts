import { getSupabaseClient } from "@/lib/supabase/client";
import type { LatLng } from "@/lib/types";

export const webMapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
export type Suggestion = { placeId: string; label: string };
type Address = { label: string; coord: LatLng };
type Maps = {
  status: [Record<string, never>, { configured: boolean }];
  autocomplete: [{ query: string }, { suggestions: Suggestion[] }];
  place: [{ placeId: string }, Address];
  geocode: [{ query: string }, Address];
  reverse: [{ coord: LatLng }, Address];
  route: [
    { origin: LatLng; destination: LatLng },
    {
      encodedPolyline: string;
      distanceMeters: number;
      durationSeconds: number;
    },
  ];
};

export async function mapsRequest<K extends keyof Maps>(
  operation: K,
  body: Maps[K][0],
  signal?: AbortSignal,
): Promise<Maps[K][1] | null> {
  if (operation !== "status" && !webMapsKey) return null;
  try {
    const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
    if (!session || signal?.aborted) return null;
    const response = await fetch("/api/maps/" + operation, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        : AbortSignal.timeout(15_000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
