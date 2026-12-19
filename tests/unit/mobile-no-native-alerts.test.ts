import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

describe("mobile native feedback guard", () => {
  it("does not use native alerts, action sheets or toasts", () => {
    const files = ["apps/mobile/app", "apps/mobile/src"].flatMap(sourceFiles);
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((file) =>
      /\bAlert\s*\.\s*alert\b|\bActionSheetIOS\b|\bToastAndroid\b/.test(
        readFileSync(file, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
