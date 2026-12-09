/**
 * Works out where the Lotto Runners web dev server is, from the phone's point of view.
 *
 * Expo Go loads the JS bundle from Metro on the laptop, so Metro's host (Constants.expoConfig.hostUri,
 * e.g. "192.168.1.20:8081") is the laptop's LAN address. The web app runs on the same laptop on
 * another port (8082 by default).
 *
 * Pure and dependency-free so it can be unit tested with vitest from the repo root.
 */

export const DEFAULT_WEB_PORT = "8082";

function isValidPort(port: string): boolean {
  if (!/^\d{1,5}$/.test(port)) return false;
  const n = Number(port);
  return n >= 1 && n <= 65535;
}

export function getWebAppUrl(
  hostUri: string | null | undefined,
  portOverride?: string,
): string | null {
  if (typeof hostUri !== "string") return null;
  let rest = hostUri.trim();
  if (!rest) return null;

  // Drop a scheme if one is present ("exp://", "http://").
  rest = rest.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  // Drop any path, query or fragment.
  rest = rest.split(/[/?#]/)[0];
  // Drop any user info.
  rest = rest.slice(rest.lastIndexOf("@") + 1);
  if (!rest) return null;

  let host: string;
  if (rest.startsWith("[")) {
    // IPv6 literal, e.g. "[::1]:8081".
    const end = rest.indexOf("]");
    if (end < 2) return null;
    host = rest.slice(0, end + 1);
    const after = rest.slice(end + 1);
    if (after && !/^:\d*$/.test(after)) return null;
  } else {
    const parts = rest.split(":");
    if (parts.length > 2) return null; // bare IPv6 without brackets is ambiguous
    host = parts[0];
    if (!host || !/^[a-z0-9.-]+$/i.test(host)) return null;
  }

  const override = portOverride?.trim();
  const port = override && isValidPort(override) ? override : DEFAULT_WEB_PORT;

  return `http://${host}:${port}`;
}
