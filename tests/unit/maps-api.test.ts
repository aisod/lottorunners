import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleMapsRequest } from "@/lib/google/maps.server";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getClaims } }) }));

const upstream = vi.fn();
const coord = { lat: -22.56, lng: 17.08 };
const query = "Windhoek";
let subject = 0;

function post(op: string, body: unknown, signedIn = true) {
  return handleMapsRequest(
    new Request("http://localhost/api/maps/" + op, {
      method: "POST",
      headers: signedIn ? { authorization: "Bearer synthetic" } : {},
      body: JSON.stringify(body),
    }),
    op,
  );
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://localhost");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture");
  vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "fixture");
  getClaims.mockResolvedValue({ data: { claims: { sub: String(++subject) } } });
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("signed-in map routes", () => {
  it("rejects absent, rejected, anonymous and missing subjects before calling Google", async () => {
    expect((await post("autocomplete", { query }, false)).status).toBe(401);
    expect(getClaims).not.toHaveBeenCalled();
    for (const result of [
      { error: true },
      { data: { claims: { sub: "guest", is_anonymous: true } } },
      { data: { claims: {} } },
    ]) {
      getClaims.mockResolvedValueOnce(result);
      expect((await post("place", { placeId: "a" })).status).toBe(401);
    }
    expect(getClaims).toHaveBeenCalledWith("synthetic");
    expect(upstream).not.toHaveBeenCalled();
  });

  it("refuses unknown operations, impersonation, oversized requests and invalid coordinates", async () => {
    for (const [op, body] of [
      ["other", {}],
      ["autocomplete", { query, userId: "another" }],
      ["place", { placeId: "../places" }],
      ["geocode", { query: "hi" }],
      ["geocode", { query: "x".repeat(201) }],
      ["geocode", { query: " ".repeat(5000) + query }],
      ["reverse", { coord: { lat: 91, lng: 1 } }],
      ["route", { origin: coord, destination: { lat: 1, lng: -181 } }],
    ] as const)
      expect((await post(op, body)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("fails closed without a key and limits each verified user separately across routes", async () => {
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "");
    for (let n = 0; n < 60; n++) expect((await post("geocode", { query })).status).toBe(503);
    expect((await post("reverse", { coord })).status).toBe(429);
    getClaims.mockResolvedValueOnce({ data: { claims: { sub: "second" } } });
    expect((await post("reverse", { coord })).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("limits Places predictions to Namibia and resolves only the selected place", async () => {
    upstream.mockResolvedValueOnce(
      Response.json({
        suggestions: [{ placePrediction: { placeId: "abc", text: { text: query } } }],
      }),
    );
    expect(await (await post("autocomplete", { query })).json()).toEqual({
      suggestions: [{ placeId: "abc", label: query }],
    });
    expect(JSON.parse(upstream.mock.calls[0][1].body)).toMatchObject({
      includedRegionCodes: ["na"],
      input: query,
    });
    // Cloudflare Workers throws on redirect: "error".
    expect(upstream.mock.calls[0][1].redirect).toBe("manual");
    upstream.mockResolvedValueOnce(
      Response.json({
        formattedAddress: query,
        location: { latitude: coord.lat, longitude: coord.lng },
      }),
    );
    expect(await (await post("place", { placeId: "abc" })).json()).toEqual({ label: query, coord });
    expect(upstream.mock.calls[1][0]).toBe("https://places.googleapis.com/v1/places/abc");
  });

  it("geocodes in both directions", async () => {
    for (const op of ["geocode", "reverse"]) {
      upstream.mockResolvedValueOnce(
        Response.json({
          status: "OK",
          results: [{ formatted_address: query, geometry: { location: coord } }],
        }),
      );
      expect(await (await post(op, op === "geocode" ? { query } : { coord })).json()).toEqual({
        label: query,
        coord,
      });
    }
    expect(new URL(upstream.mock.calls[0][0]).searchParams.get("components")).toBe("country:NA");
    expect(new URL(upstream.mock.calls[1][0]).searchParams.get("latlng")).toBe("-22.56,17.08");
  });

  it("returns driving distance, seconds and encoded line without provider metadata", async () => {
    upstream.mockResolvedValueOnce(
      Response.json({
        routes: [{ distanceMeters: 600, duration: "80.5s", polyline: { encodedPolyline: "line" } }],
      }),
    );
    const response = await post("route", { origin: coord, destination: { lat: -22, lng: 17 } });
    expect(await response.json()).toEqual({
      distanceMeters: 600,
      durationSeconds: 80.5,
      encodedPolyline: "line",
    });
    expect(JSON.parse(upstream.mock.calls[0][1].body)).toMatchObject({
      origin: { location: { latLng: { latitude: coord.lat, longitude: coord.lng } } },
      travelMode: "DRIVE",
    });
  });

  it("distinguishes no match from upstream errors and never forwards provider diagnostics", async () => {
    upstream.mockResolvedValueOnce(Response.json({ status: "ZERO_RESULTS" }));
    expect((await post("geocode", { query })).status).toBe(404);
    upstream.mockRejectedValueOnce(new Error("internal details"));
    const failed = await post("geocode", { query });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "Map lookup failed" });
  });
});
