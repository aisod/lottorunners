/**
 * One-command USB phone test launcher: `bun run mobile:usb [--port <n>] [--no-open]`.
 *
 * 1. Refuses to start unless the env Vite would load points at a local Supabase (never production).
 * 2. Finds `adb` and verifies an authorized Android phone is connected over USB.
 * 3. Forwards the web port and local Supabase port via `adb reverse` so Chrome opens
 *    `http://localhost:<port>` (secure context = live GPS works, no Wi-Fi firewall issues).
 * 4. Runs `vite dev --port <port> --host` and opens the app in Chrome on the phone.
 *
 * Never prints env values: the guard only reports a category.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnv } from "vite";
import { checkSupabaseTarget } from "./supabase-guard";
import {
  buildReversePorts,
  extractLocalSupabasePort,
  parseAdbDevices,
  parseUsbArgs,
} from "./usb-helpers";

const repoRoot = resolve(import.meta.dir, "..", "..");
const isWindows = process.platform === "win32";

function findAdbBinary(): string | null {
  const probe = spawnSync("adb", ["version"], { stdio: "ignore" });
  if (probe.status === 0) return "adb";

  const candidates: string[] = [];
  if (isWindows && process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, "Android", "Sdk", "platform-tools", "adb.exe"));
  }
  if (process.env.ANDROID_HOME) {
    candidates.push(
      join(process.env.ANDROID_HOME, "platform-tools", isWindows ? "adb.exe" : "adb"),
    );
  }
  const home = homedir();
  candidates.push(
    join(home, "Library", "Android", "sdk", "platform-tools", "adb"),
    join(home, "Android", "Sdk", "platform-tools", "adb"),
  );

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

async function waitForServer(port: string, timeoutMs = 20_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}`);
      if (res.ok || res.status < 500) return true;
    } catch {
      // Server still starting.
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

let options: ReturnType<typeof parseUsbArgs>;
try {
  options = parseUsbArgs(process.argv.slice(2));
} catch (error) {
  console.error(`[mobile:usb] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const loadedEnv = loadEnv("development", repoRoot, "");
const guard = checkSupabaseTarget(loadedEnv);
if (!guard.ok) {
  console.error(`\n[mobile:usb] Refusing to start: ${guard.reason}.`);
  console.error(
    "[mobile:usb] The phone harness only runs against a local Supabase, never production.",
  );
  console.error(
    "[mobile:usb] Follow docs/LOCAL-DATABASE-SETUP.md to point .env.development.local at it.\n",
  );
  process.exit(1);
}
console.log(`[mobile:usb] Database check passed: ${guard.reason}.`);

const adb = findAdbBinary();
if (!adb) {
  console.error("\n[mobile:usb] Could not find `adb` (Android Platform Tools).");
  console.error(
    "[mobile:usb] Download Platform Tools (~10 MB) from https://developer.android.com/tools/releases/platform-tools",
  );
  console.error("[mobile:usb] Add the platform-tools folder to PATH, then rerun.\n");
  process.exit(1);
}

const devicesResult = spawnSync(adb, ["devices"], { encoding: "utf8" });
if (devicesResult.status !== 0) {
  console.error("[mobile:usb] `adb devices` failed:", devicesResult.stderr?.trim() || "unknown");
  process.exit(1);
}

const devices = parseAdbDevices(devicesResult.stdout ?? "");
if (devices.authorized.length === 0) {
  if (devices.unauthorized.length > 0) {
    console.error("\n[mobile:usb] Android phone detected, but USB debugging is not approved yet.");
    console.error("[mobile:usb] Unlock your phone, tap 'Allow' on the USB debugging prompt,");
    console.error("[mobile:usb] then rerun `bun run mobile:usb`.\n");
  } else {
    console.error("\n[mobile:usb] No Android phone detected over USB.");
    console.error(
      "[mobile:usb] Plug in your phone with a data cable, enable USB debugging in Developer",
    );
    console.error("[mobile:usb] options, and rerun `bun run mobile:usb`.\n");
  }
  process.exit(1);
}

const serial = devices.authorized[0];
const supabasePort = extractLocalSupabasePort(loadedEnv);
const reversePorts = buildReversePorts(options.port, supabasePort);

for (const port of reversePorts) {
  const rev = spawnSync(adb, ["-s", serial, "reverse", `tcp:${port}`, `tcp:${port}`], {
    encoding: "utf8",
  });
  if (rev.status !== 0) {
    console.error(
      `[mobile:usb] Failed to forward port ${port}:`,
      rev.stderr?.trim() || rev.stdout?.trim() || "unknown error",
    );
    process.exit(1);
  }
}

console.log(`[mobile:usb] Connected to Android device ${serial}.`);
console.log(`[mobile:usb] Forwarded ports over USB: ${reversePorts.join(", ")}.`);
console.log(`[mobile:usb] Phone URL: http://localhost:${options.port}`);
if (supabasePort) {
  console.log(
    `[mobile:usb] Make sure Docker Desktop + local Supabase are running on port ${supabasePort}.`,
  );
}

let shuttingDown = false;
let webChild: ChildProcess | null = null;

function shutdown(code: number) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (webChild && webChild.exitCode === null && webChild.pid !== undefined) {
    if (isWindows) {
      spawnSync("taskkill", ["/pid", String(webChild.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      webChild.kill("SIGTERM");
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

webChild = spawn(`bun x vite dev --port ${options.port} --host`, {
  cwd: repoRoot,
  stdio: "inherit",
  shell: true,
});

webChild.on("exit", (code, signal) => {
  if (shuttingDown) return;
  console.log(`\n[mobile:usb] web server exited (${signal ?? code}).`);
  shutdown(code ?? 1);
});

if (options.openBrowser) {
  const ready = await waitForServer(options.port);
  if (ready && !shuttingDown) {
    spawnSync(
      adb,
      [
        "-s",
        serial,
        "shell",
        "am",
        "start",
        "-a",
        "android.intent.action.VIEW",
        "-d",
        `http://localhost:${options.port}`,
      ],
      { stdio: "ignore" },
    );
    console.log(`[mobile:usb] Opened http://localhost:${options.port} on your phone.`);
  }
}
