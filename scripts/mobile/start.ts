/**
 * One-command phone test harness: `bun run mobile [--port <n>]`.
 *
 * 1. Refuses to start unless the env Vite would load points at a local Supabase (never production).
 * 2. Prints this laptop's LAN address(es) so testers know what the phone will reach.
 * 3. Runs the web dev server (`vite dev --host`) and Expo (`expo start --lan`) side by side.
 *
 * Never prints env values: the guard only reports a category.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";
import { loadEnv } from "vite";
import { checkSupabaseTarget } from "./supabase-guard";

const repoRoot = resolve(import.meta.dir, "..", "..");
const mobileDir = join(repoRoot, "apps", "mobile");
const isWindows = process.platform === "win32";

function parsePort(argv: string[]): string {
  const index = argv.indexOf("--port");
  if (index === -1) return "8082";
  const value = argv[index + 1];
  const port = Number(value);
  if (!value || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("--port needs a number between 1 and 65535");
    process.exit(1);
  }
  return String(port);
}

function lanAddresses(): string[] {
  const addresses: string[] = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) addresses.push(entry.address);
    }
  }
  return addresses;
}

const port = parsePort(process.argv.slice(2));

const guard = checkSupabaseTarget(loadEnv("development", repoRoot, ""));
if (!guard.ok) {
  console.error(`\n[mobile] Refusing to start: ${guard.reason}.`);
  console.error("[mobile] The phone harness only runs against a local Supabase, never production.");
  console.error(
    "[mobile] Follow docs/LOCAL-DATABASE-SETUP.md to point .env.development.local at it.\n",
  );
  process.exit(1);
}
console.log(`[mobile] Database check passed: ${guard.reason}.`);

const addresses = lanAddresses();
if (addresses.length === 0) {
  console.warn("[mobile] No LAN IPv4 address found. Is this laptop on Wi-Fi?");
} else {
  console.log("[mobile] The phone will reach this laptop on:");
  for (const address of addresses) console.log(`  http://${address}:${port}`);
}

if (!existsSync(join(mobileDir, "node_modules"))) {
  console.log("[mobile] Installing apps/mobile dependencies (first run)...");
  const install = spawnSync("bun install", { cwd: mobileDir, stdio: "inherit", shell: true });
  if (install.status !== 0) process.exit(install.status ?? 1);
}

const children: ChildProcess[] = [];
let shuttingDown = false;

function killChild(child: ChildProcess) {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (isWindows) {
    // shell: true wraps the command in cmd.exe; kill the whole tree, not just the shell.
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

function shutdown(code: number) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) killChild(child);
  process.exit(code);
}

function run(name: string, command: string, cwd: string) {
  const child = spawn(command, {
    cwd,
    stdio: "inherit",
    shell: true,
    env: { ...process.env, EXPO_PUBLIC_WEB_PORT: port },
  });
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    console.log(`\n[mobile] ${name} exited (${signal ?? code}). Stopping the other process.`);
    shutdown(code ?? 1);
  });
  children.push(child);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

run("web", `bun x vite dev --port ${port} --host`, repoRoot);
run("expo", "bun x expo start --lan", mobileDir);
