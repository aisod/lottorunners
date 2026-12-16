import { useEffect, useRef, useState } from "react";
import { mapsRequest, webMapsKey, type Suggestion } from "@/lib/google/maps-client";
import type { LatLng } from "./types";

export interface AddressResult {
  label: string;
  shortLabel: string;
  coord: LatLng;
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
  address?: { suburb?: string; city?: string; town?: string; village?: string };
}

type SearchResult = AddressResult | (Suggestion & { shortLabel: string });

// Fetch place details only for the selected prediction.
export function useAddressSearch(query: string, near: LatLng | null, field?: string | null) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const selection = useRef<AbortController | null>(null);
  const lat = webMapsKey ? undefined : near?.lat;
  const lng = webMapsKey ? undefined : near?.lng;

  async function select(result: SearchResult, onPick: (address: AddressResult) => void) {
    if ("coord" in result) return onPick(result);
    selection.current?.abort();
    const controller = new AbortController();
    selection.current = controller;
    setLoading(true);
    const place = await mapsRequest("place", { placeId: result.placeId }, controller.signal);
    if (controller.signal.aborted) return;
    setLoading(false);
    if (place) onPick({ ...place, shortLabel: result.shortLabel });
    else setResults([]);
  }

  useEffect(() => {
    const q = (query ?? "").trim();
    setResults([]);
    if (q.length < 3) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const fetchTimeout = setTimeout(() => {
      ctrl.abort();
      setLoading(false);
    }, 15_000);
    const timer = setTimeout(async () => {
      try {
        if (webMapsKey) {
          const data = await mapsRequest("autocomplete", { query: q }, ctrl.signal);
          if (!ctrl.signal.aborted) {
            setResults((data?.suggestions ?? []).map((s) => ({ ...s, shortLabel: s.label })));
          }
          return;
        }
        const params = new URLSearchParams({
          q,
          format: "json",
          addressdetails: "1",
          limit: "6",
          countrycodes: "na",
        });
        if (lat !== undefined && lng !== undefined) {
          // 0.5° box around the user (~55km) — soft viewbox bias
          const d = 0.5;
          params.set("viewbox", `${lng - d},${lat + d},${lng + d},${lat - d}`);
          params.set("bounded", "0");
        }
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?${params.toString()}`,
          {
            signal: ctrl.signal,
            headers: { "Accept-Language": "en" },
          },
        );
        if (!res.ok) throw new Error("geocode failed");
        const data: NominatimItem[] = await res.json();
        const mapped: AddressResult[] = data.map((it) => {
          const a = it.address ?? {};
          const sub = a.suburb ?? a.city ?? a.town ?? a.village ?? "";
          const head = it.name || it.display_name.split(",")[0];
          return {
            label: it.display_name,
            shortLabel: sub ? `${head} · ${sub}` : head,
            coord: { lat: parseFloat(it.lat), lng: parseFloat(it.lon) },
          };
        });
        if (!ctrl.signal.aborted) setResults(mapped);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setResults([]);
      } finally {
        clearTimeout(fetchTimeout);
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      selection.current?.abort();
      ctrl.abort();
      clearTimeout(timer);
      clearTimeout(fetchTimeout);
    };
  }, [query, lat, lng, field]);

  return { results, loading, select };
}
