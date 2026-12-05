import { beforeEach, describe, expect, it } from "vitest";
import { getRunnerBankDetails, saveRunnerBankDetails } from "@/lib/runner-workflow";

const KEY = "lr-runner-bank-details";

describe("runner bank details storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("keeps only the last 4 digits of the account number in the browser", () => {
    saveRunnerBankDetails({
      bankName: "FNB Namibia",
      accountHolder: "Test Runner",
      accountNumber: "62001234567",
      branchCode: "280172",
    });

    const raw = localStorage.getItem(KEY) ?? "";
    expect(raw).not.toContain("62001234567");
    expect(getRunnerBankDetails().accountNumber).toBe("4567");
  });

  it("trims a full account number saved by an older version", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        bankName: "FNB Namibia",
        accountHolder: "Test Runner",
        accountNumber: "62001234567",
        branchCode: "280172",
      }),
    );

    expect(getRunnerBankDetails().accountNumber).toBe("4567");
    expect(localStorage.getItem(KEY)).not.toContain("62001234567");
  });

  it("returns empty details instead of a sample account when nothing is saved", () => {
    expect(getRunnerBankDetails()).toEqual({
      bankName: "",
      accountHolder: "",
      accountNumber: "",
      branchCode: "",
    });
  });
});
