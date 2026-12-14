// Run with Node 20.12+ against a file chosen by the operator. Never load ambient credentials.
import { readFile } from "node:fs/promises";
import { connect } from "node:net";
import { connect as startTls } from "node:tls";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";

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

// Wait for the final "xyz " line of a potentially fragmented, multiline SMTP reply.
function reply(socket, command) {
  return new Promise((resolve, reject) => {
    let text = "";
    const timer = setTimeout(failed, timeout);
    function cleanup() {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("error", failed);
      socket.off("close", failed);
    }
    function failed() {
      cleanup();
      reject(new Error("SMTP connection failed"));
    }
    function receive(chunk) {
      text += chunk.toString("ascii");
      if (/^\d{3} [^\r\n]*\r\n$/m.test(text)) {
        cleanup();
        resolve(text.trimEnd());
      }
    }
    socket.on("data", receive);
    socket.once("error", failed);
    socket.once("close", failed);
    if (command) socket.write(command + "\r\n");
  });
}

async function brevo(open, upgrade, login, key) {
  const host = "smtp-relay.brevo.com";
  const raw = open({ host, port: 587 });
  let socket = raw;
  const hello = "EHLO localhost";
  const encode = (value) => Buffer.from(value).toString("base64");
  try {
    if (!(await reply(raw)).startsWith("220")) return false;
    if (!/^250[ -]STARTTLS\s*$/im.test(await reply(raw, hello))) return false;
    if (!(await reply(raw, "STARTTLS")).startsWith("220")) return false;
    socket = upgrade({ socket: raw, servername: host, rejectUnauthorized: true });
    if (!(await reply(socket, hello)).startsWith("250")) return false;
    const accepted =
      (await reply(socket, "AUTH LOGIN")).startsWith("334") &&
      (await reply(socket, encode(login))).startsWith("334") &&
      (await reply(socket, encode(key))).startsWith("235");
    await reply(socket, "QUIT");
    return accepted;
  } finally {
    socket.destroy();
    if (raw !== socket) raw.destroy();
  }
}

export async function checkKeys(
  file = ".env.local",
  { read = readFile, fetch = globalThis.fetch, open = connect, upgrade = startTls } = {},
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
      retry(() => brevo(open, upgrade, login, key)),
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
