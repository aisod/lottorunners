import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("C3 permission and billing wiring", () => {
  it("uses the shared explanation for each permission type", () => {
    const images = readFileSync("apps/mobile/src/private-images.ts", "utf8");
    const location = readFileSync("apps/mobile/src/location.ts", "utf8");
    expect(images).toContain('camera ? "camera" : "photos"');
    expect(images).toContain('explainPermission(kind, true)');
    expect(location).toContain('explainPermission("location", true)');
    expect(location).toContain('explainPermission("location")');
  });
  it("opens a viewer without a folder picker", () => {
    const billing = readFileSync("apps/mobile/src/components/BillingDownload.tsx", "utf8");
    expect(billing).toContain("<WebView");
    expect(billing).toContain('label="Share"');
    expect(billing).not.toContain("StorageAccessFramework");
  });
});
