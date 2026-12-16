import { describe, expect, it } from "vitest";
import { deletionStatusMessage } from "../../apps/mobile/src/deletion-status";

describe("account deletion status shown in the app", () => {
  it("keeps the received and review wording for the early stages", () => {
    expect(deletionStatusMessage("requested")).toBe("Your deletion request was received.");
    expect(deletionStatusMessage("review")).toBe("Operations is reviewing open activity.");
  });

  it("says the account is being closed once it is frozen or being cleaned up", () => {
    for (const status of ["processing", "freezing", "cleanup_running"]) {
      expect(deletionStatusMessage(status)).toMatch(/^Your account is being closed\./);
    }
  });

  it("tells the person a failed step will be retried and the account stays paused", () => {
    expect(deletionStatusMessage("retry_needed")).toMatch(/try again|retry/i);
    expect(deletionStatusMessage("retry_needed")).toMatch(/paused/i);
  });

  it("says the account is removed and records are kept for the retention period", () => {
    for (const status of ["account_removed_retention_pending", "complete"]) {
      expect(deletionStatusMessage(status)).toMatch(/^Your account has been removed\./);
      expect(deletionStatusMessage(status)).toMatch(/retention/i);
    }
  });

  it("never claims a request was merely received for a stage it does not know", () => {
    expect(deletionStatusMessage("something_new")).not.toBe("Your deletion request was received.");
    expect(deletionStatusMessage("something_new")).toMatch(/in progress/i);
  });
});
