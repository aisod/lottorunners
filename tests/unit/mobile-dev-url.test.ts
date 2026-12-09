import { describe, expect, it } from "vitest";
import { DEFAULT_WEB_PORT, getWebAppUrl } from "../../apps/mobile/src/dev-url";

describe("getWebAppUrl", () => {
  it("defaults to port 8082", () => {
    expect(DEFAULT_WEB_PORT).toBe("8082");
  });

  it("swaps the Metro port for the web port", () => {
    expect(getWebAppUrl("192.168.1.20:8081")).toBe("http://192.168.1.20:8082");
  });

  it("uses a port override", () => {
    expect(getWebAppUrl("192.168.1.20:8081", "9000")).toBe("http://192.168.1.20:9000");
  });

  it.each([null, undefined, ""])("returns null for %s", (hostUri) => {
    expect(getWebAppUrl(hostUri)).toBeNull();
  });

  it("ignores a path after the host", () => {
    expect(getWebAppUrl("192.168.1.20:8081/foo")).toBe("http://192.168.1.20:8082");
  });

  it("keeps IPv6 brackets", () => {
    expect(getWebAppUrl("[::1]:8081")).toBe("http://[::1]:8082");
  });
});
