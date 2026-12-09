/**
 * Production-database guard for the phone test harness (`bun run mobile`).
 *
 * Pure: no fs or process access, so it is easy to unit test. The caller loads env the way Vite
 * does and passes it in. Reasons describe the category only and never include the URL or host.
 */

export type SupabaseTargetCheck = { ok: true; reason: string } | { ok: false; reason: string };

function parseIpv4(hostname: string): number[] | null {
  const parts = hostname.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    octets.push(value);
  }
  return octets;
}

function isLoopbackHost(hostname: string): boolean {
  if (hostname === "localhost" || hostname.endsWith(".localhost")) return true;
  if (hostname === "::1" || hostname === "[::1]") return true;
  const ip = parseIpv4(hostname);
  return ip !== null && ip[0] === 127;
}

function isPrivateIpv4(hostname: string): boolean {
  const ip = parseIpv4(hostname);
  if (!ip) return false;
  const [a, b] = ip;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT / Tailscale
  return false;
}

function isAllowLocalDev(value: string | undefined): boolean {
  return value === "true" || value === "1";
}

/**
 * The browser reads VITE_SUPABASE_URL; server code (SSR auth middleware, server client, password
 * reset) reads SUPABASE_URL. Both must be local, or a local browser URL could hide a production
 * server URL.
 */
const SUPABASE_URL_KEYS = ["VITE_SUPABASE_URL", "SUPABASE_URL"] as const;

export function checkSupabaseTarget(env: Record<string, string | undefined>): SupabaseTargetCheck {
  const urls = SUPABASE_URL_KEYS.map((key) => ({ key, raw: env[key]?.trim() ?? "" })).filter(
    (entry) => entry.raw !== "",
  );

  if (urls.length === 0) {
    if (isAllowLocalDev(env.VITE_ALLOW_LOCAL_DEV?.trim())) {
      return { ok: true, reason: "No Supabase URL set; browser-only local mode is enabled" };
    }
    return {
      ok: false,
      reason: "No Supabase URL set and browser-only local mode (VITE_ALLOW_LOCAL_DEV) is off",
    };
  }

  let firstOk: SupabaseTargetCheck | null = null;
  for (const { key, raw } of urls) {
    const result = checkUrl(raw);
    if (!result.ok) return { ok: false, reason: `${key}: ${result.reason}` };
    firstOk ??= result;
  }
  return firstOk as SupabaseTargetCheck;
}

function checkUrl(raw: string): SupabaseTargetCheck {
  let hostname: string;
  try {
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
    hostname = new URL(withScheme).hostname.toLowerCase();
  } catch {
    return { ok: false, reason: "Supabase URL could not be parsed" };
  }
  if (!hostname) return { ok: false, reason: "Supabase URL could not be parsed" };

  if (isLoopbackHost(hostname)) {
    return { ok: true, reason: "Supabase URL is a loopback (this laptop) host" };
  }
  if (isPrivateIpv4(hostname)) {
    return { ok: true, reason: "Supabase URL is a private network address" };
  }
  return { ok: false, reason: "Supabase URL is a public host" };
}
