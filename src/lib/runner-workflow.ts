import { canRunnerAcceptJobs } from "./runner-account";

export type RunnerJobStatus = "arrived" | "in-progress";

export interface RunnerBankDetails {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchCode: string;
}

const RUNNER_BANK_DETAILS_KEY = "lr-runner-bank-details";
const RUNNER_ONLINE_KEY = "lr-runner-online-v1";

export function getRunnerOnline(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(RUNNER_ONLINE_KEY) === "true";
}

export function setRunnerOnline(online: boolean): void {
  if (typeof window === "undefined") return;
  if (online && !canRunnerAcceptJobs()) return;
  window.localStorage.setItem(RUNNER_ONLINE_KEY, online ? "true" : "false");
  window.dispatchEvent(new Event("lr-runner-online-changed"));
}

export function clearRunnerOnline(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(RUNNER_ONLINE_KEY);
}

const EMPTY_BANK_DETAILS: RunnerBankDetails = {
  bankName: "",
  accountHolder: "",
  accountNumber: "",
  branchCode: "",
};

/** Only the last 4 digits of the account number may be kept in the browser. */
function lastFourDigits(accountNumber: string): string {
  return accountNumber.replace(/\D/g, "").slice(-4);
}

export function getRunnerBankDetails(): RunnerBankDetails {
  if (typeof window === "undefined") return { ...EMPTY_BANK_DETAILS };

  const rawValue = window.localStorage.getItem(RUNNER_BANK_DETAILS_KEY);
  if (!rawValue) return { ...EMPTY_BANK_DETAILS };

  try {
    const parsed = JSON.parse(rawValue) as Partial<RunnerBankDetails>;
    const details: RunnerBankDetails = {
      bankName: parsed.bankName ?? "",
      accountHolder: parsed.accountHolder ?? "",
      accountNumber: lastFourDigits(parsed.accountNumber ?? ""),
      branchCode: parsed.branchCode ?? "",
    };
    // Older versions saved the full account number; trim it on first read.
    if (parsed.accountNumber !== details.accountNumber) saveRunnerBankDetails(details);
    return details;
  } catch {
    return { ...EMPTY_BANK_DETAILS };
  }
}

export function saveRunnerBankDetails(details: RunnerBankDetails): void {
  if (typeof window === "undefined") return;
  const safeDetails: RunnerBankDetails = {
    ...details,
    accountNumber: lastFourDigits(details.accountNumber),
  };
  window.localStorage.setItem(RUNNER_BANK_DETAILS_KEY, JSON.stringify(safeDetails));
}

export function maskAccountNumber(accountNumber: string): string {
  const suffix = accountNumber.slice(-4);
  return `****${suffix}`;
}
