import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { MapsWarning } from "../../src/components/maps-warning";
import { handleMapsRequest } from "../../src/lib/google/maps.server";

vi.mock("../../src/lib/api-user.server", async (load) => ({
  ...(await load<typeof import("../../src/lib/api-user.server")>()),
  requireApiUser: async (request: Request) =>
    request.headers.has("authorization") ? "synthetic-user" : new Response(null, { status: 401 }),
}));

const request = (signedIn = true) =>
  new Request("http://localhost/api/maps/status", {
    method: "POST",
    headers: signedIn ? { Authorization: "Bearer synthetic" } : {},
  });

afterEach(() => vi.unstubAllEnvs());

it("exposes only the configuration flag to a signed-in session", async () => {
  vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", " ");
  const absent = await handleMapsRequest(request(), "status");
  expect(absent.headers.get("cache-control")).toBe("no-store");
  expect(await absent.json()).toEqual({ configured: false });
  vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "synthetic");
  expect(await (await handleMapsRequest(request(), "status")).json()).toEqual({ configured: true });
  expect((await handleMapsRequest(request(false), "status")).status).toBe(401);
});

it("shows the missing server key on the admin warning", () => {
  expect(renderToStaticMarkup(createElement(MapsWarning, { status: "missing" }))).toContain(
    "GOOGLE_MAPS_SERVER_KEY is not configured",
  );
  expect(renderToStaticMarkup(createElement(MapsWarning, { status: "configured" }))).toBe("");
});
