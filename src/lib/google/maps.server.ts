import { z } from "zod";
import { apiError, requireApiUser } from "@/lib/api-user.server";

const point = z
  .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
  .strict();
const query = z.string().trim().min(3).max(200);
const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("autocomplete"), query }).strict(),
  z
    .object({
      op: z.literal("place"),
      placeId: z
        .string()
        .max(256)
        .regex(/^[\w-]+$/),
    })
    .strict(),
  z.object({ op: z.literal("geocode"), query }).strict(),
  z.object({ op: z.literal("reverse"), coord: point }).strict(),
  z.object({ op: z.literal("route"), origin: point, destination: point }).strict(),
]);

const address = z.object({ label: z.string().min(1), coord: point });
const suggestions = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z.object({
          placeId: z.string().min(1),
          text: z.object({ text: z.string().min(1) }),
        }),
      }),
    )
    .default([]),
});
const routes = z.object({
  routes: z
    .array(
      z.object({
        distanceMeters: z.number().nonnegative(),
        duration: z.string().regex(/^\d+(\.\d+)?s$/),
        polyline: z.object({ encodedPolyline: z.string().min(1) }),
      }),
    )
    .default([]),
});

// Shared across all operations within this worker. Reclaim expired subjects lazily.
const usage = new Map<string, { until: number; count: number }>();
function allow(userId: string) {
  const now = Date.now();
  for (const [id, window] of usage) {
    if (window.until > now) break;
    usage.delete(id);
  }
  const window = usage.get(userId) ?? { until: now + 60_000, count: 0 };
  usage.set(userId, window);
  return ++window.count <= 60;
}

const maxBytes = 4096;
async function parseInput(request: Request, op: string) {
  if (!request.body || Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    json += decoder.decode(value, { stream: true });
  }
  const body = JSON.parse(json + decoder.decode());
  if (!body || typeof body !== "object" || Array.isArray(body) || "op" in body) return null;
  return input.parse({ ...body, op });
}

function location({ lat, lng }: z.infer<typeof point>) {
  return { latitude: lat, longitude: lng };
}

async function lookup(args: z.infer<typeof input>, key: string) {
  async function google(url: string, fields?: string, body?: unknown) {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: fields
        ? { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": fields }
        : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
      // Workers rejects "error"; a redirect is not ok, so it still fails below.
      redirect: "manual",
    });
    if (!response.ok) throw new Error("Google request failed");
    return response.json();
  }

  switch (args.op) {
    case "autocomplete": {
      const data = await google(
        "https://places.googleapis.com/v1/places:autocomplete",
        "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
        { input: args.query, includedRegionCodes: ["na"], languageCode: "en" },
      );
      return {
        suggestions: suggestions.parse(data).suggestions.map(({ placePrediction: p }) => ({
          placeId: p.placeId,
          label: p.text.text,
        })),
      };
    }
    case "place": {
      const data = await google(
        "https://places.googleapis.com/v1/places/" + encodeURIComponent(args.placeId),
        "formattedAddress,location",
      );
      return address.parse({
        label: data.formattedAddress,
        coord: { lat: data.location.latitude, lng: data.location.longitude },
      });
    }
    case "geocode":
    case "reverse": {
      const params = new URLSearchParams({ key, language: "en" });
      if (args.op === "geocode") {
        params.set("address", args.query);
        params.set("components", "country:NA");
      } else {
        params.set("latlng", [args.coord.lat, args.coord.lng].join(","));
      }
      const data = await google("https://maps.googleapis.com/maps/api/geocode/json?" + params);
      if (data.status === "ZERO_RESULTS") return null;
      if (data.status !== "OK") throw new Error("Geocoding failed");
      const first = data.results[0];
      return address.parse({ label: first.formatted_address, coord: first.geometry.location });
    }
    case "route": {
      const data = await google(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
        {
          origin: { location: { latLng: location(args.origin) } },
          destination: { location: { latLng: location(args.destination) } },
          travelMode: "DRIVE",
        },
      );
      const first = routes.parse(data).routes[0];
      if (!first) return null;
      return {
        distanceMeters: first.distanceMeters,
        durationSeconds: parseFloat(first.duration),
        encodedPolyline: first.polyline.encodedPolyline,
      };
    }
  }
}

export async function handleMapsRequest(request: Request, operation: string) {
  const user = await requireApiUser(request);
  if (typeof user !== "string") return user;
  if (!allow(user)) return apiError(429, "Too many requests");
  const key = process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (operation === "status") {
    return Response.json(
      { configured: Boolean(key) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const args = await parseInput(request, operation).catch(() => null);
  if (!args) return apiError(400, "Invalid map request");
  if (!key) return apiError(503, "Maps unavailable");
  try {
    const result = await lookup(args, key);
    return result
      ? Response.json(result, { headers: { "Cache-Control": "no-store" } })
      : apiError(404, "No match");
  } catch {
    return apiError(502, "Map lookup failed");
  }
}
