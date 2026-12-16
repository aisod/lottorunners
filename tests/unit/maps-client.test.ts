import { afterEach, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClient: () => ({ auth: { getSession } }),
}));

const coord = { lat: -22.56, lng: 17.08 };
const query = "Windhoek";
const request = vi.fn();

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("debounces predictions and resolves only the selected place", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "fixture");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request);
  getSession.mockResolvedValue({ data: { session: { access_token: "synthetic" } } });
  request.mockResolvedValueOnce(
    Response.json({
      suggestions: [
        { placeId: "a", label: "First" },
        { placeId: "b", label: "Second" },
      ],
    }),
  );
  request.mockResolvedValueOnce(Response.json({ label: "Second address", coord }));
  const { useAddressSearch } = await import("@/lib/use-address-search");
  const onPick = vi.fn();
  let search: ReturnType<typeof useAddressSearch>;
  function Search({ text }: { text: string }) {
    search = useAddressSearch(text, null);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  vi.useFakeTimers();
  try {
    await act(() => root.render(createElement(Search, { text: "Win" })));
    await act(() => root.render(createElement(Search, { text: query })));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe("/api/maps/autocomplete");
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ query });
    await act(() => search.select(search.results[1], onPick));
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe("/api/maps/place");
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ placeId: "b" });
    expect(onPick).toHaveBeenCalledWith({ label: "Second address", shortLabel: "Second", coord });
  } finally {
    await act(() => root.unmount());
  }
});

it("uses Nominatim without a web map key and never calls the Google proxy", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
  vi.stubGlobal("fetch", request);
  request.mockResolvedValueOnce(
    Response.json([{ display_name: query, lat: String(coord.lat), lon: String(coord.lng) }]),
  );
  const { geocodeAddress } = await import("@/lib/geocode-address");
  expect(await geocodeAddress(query)).toMatchObject({ coord, label: query });
  expect(new URL(request.mock.calls[0][0]).hostname).toBe("nominatim.openstreetmap.org");
  expect(new URL(request.mock.calls[0][0]).searchParams.get("countrycodes")).toBe("na");
  const { mapsRequest } = await import("@/lib/google/maps-client");
  expect(await mapsRequest("reverse", { coord })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
  expect(getSession).not.toHaveBeenCalled();
});

it("restricts Nominatim address suggestions to Namibia", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", request);
  request.mockResolvedValueOnce(Response.json([]));
  const { useAddressSearch } = await import("@/lib/use-address-search");
  function Search() {
    useAddressSearch("Independence Avenue", null);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  vi.useFakeTimers();
  try {
    await act(() => root.render(createElement(Search)));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(new URL(request.mock.calls[0][0]).searchParams.get("countrycodes")).toBe("na");
  } finally {
    await act(() => root.unmount());
  }
});

it("uses the signed-in web session and never falls back across providers", async () => {
  vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "fixture");
  vi.stubGlobal("fetch", request);
  getSession
    .mockResolvedValueOnce({ data: { session: null } })
    .mockResolvedValue({ data: { session: { access_token: "synthetic" } } });
  const { geocodeAddress } = await import("@/lib/geocode-address");
  expect(await geocodeAddress(query)).toBeNull();
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(Response.json({ label: query, coord }));
  expect(await geocodeAddress(query)).toEqual({ label: query, shortLabel: query, coord });
  expect(request).toHaveBeenCalledWith(
    "/api/maps/geocode",
    expect.objectContaining({
      body: JSON.stringify({ query }),
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer synthetic" }),
    }),
  );
  request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await geocodeAddress(query)).toBeNull();
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    "/api/maps/geocode",
    "/api/maps/geocode",
  ]);
});
