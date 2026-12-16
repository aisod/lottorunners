import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("explains that sign-in is unavailable without developer setup language", () => {
  const screen = readFileSync("apps/mobile/app/customer/signin.tsx", "utf8");
  expect(screen).not.toContain("requires a local server connection");
  expect(screen).toContain("Sign-in is unavailable right now.");
});
