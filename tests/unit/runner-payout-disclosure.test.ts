import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("does not promise automatic runner payouts before processing is connected", () => {
  const settings = readFileSync("src/routes/runner.settings.tsx", "utf8");
  const banking = readFileSync("src/routes/runner.onboarding.banking.tsx", "utf8");
  const dashboard = readFileSync("src/routes/runner.dashboard.tsx", "utf8");
  expect(settings).not.toContain('value="Weekly Friday"');
  expect(settings).not.toContain("Weekly runner payouts are sent");
  expect(banking).not.toContain("receive automatic weekly payouts every Friday");
  expect(banking).toContain("Payout processing is not connected yet");
  expect(dashboard).not.toContain('title="Next payout"');
});
