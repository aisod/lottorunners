import { describe, expect, it } from "vitest";
import {
  buildReversePorts,
  DEFAULT_USB_WEB_PORT,
  extractLocalSupabasePort,
  parseAdbDevices,
  parseUsbArgs,
} from "../../scripts/mobile/usb-helpers";

describe("parseUsbArgs", () => {
  it("uses defaults when no flags are passed", () => {
    expect(parseUsbArgs([])).toEqual({ port: DEFAULT_USB_WEB_PORT, openBrowser: true });
  });

  it("parses --port and --no-open", () => {
    expect(parseUsbArgs(["--port", "8090", "--no-open"])).toEqual({
      port: "8090",
      openBrowser: false,
    });
  });

  // Each case is wrapped in an extra array so it.each passes the whole argv list as one argument.
  it.each<[string[]]>([
    [["--port"]],
    [["--port", "abc"]],
    [["--port", "0"]],
    [["--port", "70000"]],
  ])("throws on invalid port args %j", (args) => {
    expect(() => parseUsbArgs(args)).toThrow(/--port/);
  });
});

describe("extractLocalSupabasePort", () => {
  it("extracts explicit loopback ports from VITE_SUPABASE_URL or SUPABASE_URL", () => {
    expect(extractLocalSupabasePort({ VITE_SUPABASE_URL: "http://127.0.0.1:54401" })).toBe("54401");
    expect(extractLocalSupabasePort({ SUPABASE_URL: "http://localhost:54321" })).toBe("54321");
  });

  it("prefers VITE_SUPABASE_URL over SUPABASE_URL", () => {
    expect(
      extractLocalSupabasePort({
        VITE_SUPABASE_URL: "http://localhost:54401",
        SUPABASE_URL: "http://localhost:54321",
      }),
    ).toBe("54401");
  });

  it("returns null for non-loopback LAN addresses or empty env", () => {
    expect(extractLocalSupabasePort({ VITE_SUPABASE_URL: "http://192.168.1.20:54401" })).toBeNull();
    expect(extractLocalSupabasePort({})).toBeNull();
  });

  it("falls back to default http/https port for loopback without explicit port", () => {
    expect(extractLocalSupabasePort({ VITE_SUPABASE_URL: "http://localhost" })).toBe("80");
    expect(extractLocalSupabasePort({ VITE_SUPABASE_URL: "https://localhost" })).toBe("443");
  });
});

describe("parseAdbDevices", () => {
  it("classifies authorized, unauthorized, and offline devices", () => {
    const sample = [
      "* daemon not running; starting now at tcp:5037",
      "* daemon started successfully",
      "List of devices attached",
      "TESTSERIAL0001\tdevice",
      "ABCD1234\tunauthorized",
      "EFGH5678\toffline",
      "",
    ].join("\n");

    expect(parseAdbDevices(sample)).toEqual({
      authorized: ["TESTSERIAL0001"],
      unauthorized: ["ABCD1234"],
      offline: ["EFGH5678"],
    });
  });

  it("handles an empty device list", () => {
    expect(parseAdbDevices("List of devices attached\n\n")).toEqual({
      authorized: [],
      unauthorized: [],
      offline: [],
    });
  });
});

describe("buildReversePorts", () => {
  it("combines web and Supabase ports without duplicates", () => {
    expect(buildReversePorts("8082", "54401")).toEqual(["8082", "54401"]);
    expect(buildReversePorts("8082", null)).toEqual(["8082"]);
    expect(buildReversePorts("8082", "8082")).toEqual(["8082"]);
  });
});
