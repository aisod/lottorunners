/**
 * Pure helpers for the USB phone test launcher (`bun run mobile:usb`).
 *
 * Kept free of fs/process access so Vitest can test every edge case from the repo root.
 */

export const DEFAULT_USB_WEB_PORT = "8082";

export type UsbCliOptions = {
  port: string;
  openBrowser: boolean;
};

export type AdbDevicesSummary = {
  authorized: string[];
  unauthorized: string[];
  offline: string[];
};

export function parseUsbArgs(argv: string[]): UsbCliOptions {
  let port = DEFAULT_USB_WEB_PORT;
  let openBrowser = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--no-open") {
      openBrowser = false;
      continue;
    }
    if (arg === "--port") {
      const value = argv[i + 1];
      const parsed = Number(value);
      if (!value || !Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        throw new Error("--port needs a number between 1 and 65535");
      }
      port = String(parsed);
      i += 1;
    }
  }

  return { port, openBrowser };
}

function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".localhost")) return true;
  if (lower === "::1" || lower === "[::1]") return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lower);
}

/**
 * Extract the local loopback port for Supabase (e.g. "54401") so `adb reverse` can forward it
 * to the phone. Returns null when Supabase is unset (offline mode) or already on a LAN IP.
 */
export function extractLocalSupabasePort(env: Record<string, string | undefined>): string | null {
  const raw = env.VITE_SUPABASE_URL?.trim() || env.SUPABASE_URL?.trim() || "";
  if (!raw) return null;

  let parsed: URL;
  try {
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  if (!isLoopbackHostname(parsed.hostname)) return null;
  if (parsed.port) return parsed.port;
  return parsed.protocol === "https:" ? "443" : "80";
}

export function parseAdbDevices(stdout: string): AdbDevicesSummary {
  const summary: AdbDevicesSummary = {
    authorized: [],
    unauthorized: [],
    offline: [],
  };

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of devices") || line.startsWith("*")) continue;
    const [serial, state] = line.split(/\s+/);
    if (!serial || !state) continue;
    if (state === "device") summary.authorized.push(serial);
    else if (state === "unauthorized") summary.unauthorized.push(serial);
    else if (state === "offline") summary.offline.push(serial);
  }

  return summary;
}

export function buildReversePorts(webPort: string, supabasePort: string | null): string[] {
  const ports = [webPort];
  if (supabasePort && !ports.includes(supabasePort)) {
    ports.push(supabasePort);
  }
  return ports;
}
