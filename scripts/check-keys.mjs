// Run with Node 20.12+ against a file chosen by the operator. Never load ambient credentials.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { brevoSmtp } from "./brevo-smtp.mjs";

const timeout = 10_000;

// A negative response is final. Only a transport failure gets another attempt.
async function retry(operation) {
  try {
    return await operation();
  } catch {
    return operation();
  }
}

async function request(fetch, url, body, headers) {
  return retry(async () => {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json", ...headers } : {},
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
      redirect: "manual",
    });
    const text = await response.text();
    return response.ok ? text.trim() : "";
  });
}

async function google(fetch, key) {
  const fields = (mask) => ({ "X-Goog-Api-Key": key, "X-Goog-FieldMask": mask });
  const point = (latitude, longitude) => ({ location: { latLng: { latitude, longitude } } });
  const params = new URLSearchParams({ address: "Windhoek", components: "country:NA", key });
  const [places, geocode, route] = await Promise.all([
    request(
      fetch,
      "https://places.googleapis.com/v1/places:autocomplete",
      { input: "Windhoek", includedRegionCodes: ["na"] },
      fields("suggestions.placePrediction.placeId"),
    ),
    request(fetch, "https://maps.googleapis.com/maps/api/geocode/json?" + params),
    request(
      fetch,
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        origin: point(-22.56, 17.08),
        destination: point(-22.61, 17.09),
        travelMode: "DRIVE",
      },
      fields("routes.distanceMeters"),
    ),
  ]);
  return (
    JSON.parse(places).suggestions?.[0]?.placePrediction?.placeId &&
    JSON.parse(geocode).status === "OK" &&
    JSON.parse(route).routes?.[0]?.distanceMeters > 0
  );
}

async function payToday(fetch, handle, key) {
  // Match paytoday-provider.ts through getAccessToken only. No checkout or lookup.
  const text = await request(fetch, "https://admin.today.com.na/web/configuration/intent/", {
    v: "12.12.2024",
    handle,
    key,
  });
  const body = /^[{"]/.test(text) ? JSON.parse(text) : text;
  const jwt = typeof body === "string" ? body : body.token;
  const parts = jwt.split(".");
  if (parts.length !== 3) return false;
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  const access = payload?.data?.authorization?.access_token;
  return typeof access === "string" && access.trim().length > 0;
}

export async function checkKeys(
  file = ".env.local",
  { read = readFile, fetch = globalThis.fetch, open, upgrade } = {},
) {
  let env;
  try {
    env = parseEnv(await read(file, "utf8"));
  } catch (error) {
    const status = error.code === "ENOENT" ? "missing" : "fails";
    return ["Google", "Brevo", "PayToday"].map((name) => name + ": " + status);
  }
  async function check(name, keys, run) {
    const values = keys.map((key) => env[key]?.trim());
    if (!values.every(Boolean)) return name + ": missing";
    try {
      if (await run(...values)) return name + ": works";
    } catch {
      // Transport and parser errors can contain request URLs, credentials or response bodies.
    }
    return name + ": fails";
  }
  return Promise.all([
    check("Google", ["GOOGLE_MAPS_SERVER_KEY"], (key) => google(fetch, key)),
    check("Brevo", ["BREVO_SMTP_LOGIN", "BREVO_SMTP_KEY"], (login, key) =>
      retry(async () => (await brevoSmtp(login, key, { open, upgrade })).accepted),
    ),
    check("PayToday", ["PAYTODAY_SHOP_HANDLE", "PAYTODAY_SHOP_KEY"], (handle, key) =>
      payToday(fetch, handle, key),
    ),
  ]);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const lines = await checkKeys(process.argv[2]);
  console.log(lines.join("\n"));
  if (lines.some((line) => !line.endsWith(": works"))) process.exitCode = 1;
}
