import type { PaymentStatus, PaymentType } from "./types";

/** Labels and formatting for the payment screens. Browser-safe, no server imports. */

/** N$ with cents, e.g. "N$ 1,250.50". */
export function formatPaymentAmount(amountNad: number): string {
  if (!Number.isFinite(amountNad)) return "N$ –";
  return `N$ ${amountNad.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  full: "Full payment",
  first_half: "First half",
  second_half: "Second half",
};

export const PAY_BUTTON_LABEL: Record<PaymentType, string> = {
  full: "Pay in full",
  first_half: "Pay first half",
  second_half: "Pay second half",
};

export type PaymentBadgeTone = "success" | "pending" | "failed" | "neutral";

export function paymentStatusDisplay(status: PaymentStatus): {
  label: string;
  tone: PaymentBadgeTone;
} {
  switch (status) {
    case "completed":
      return { label: "Paid", tone: "success" };
    case "pending":
    case "processing":
      return { label: "Pending", tone: "pending" };
    case "failed":
      return { label: "Failed", tone: "failed" };
    case "expired":
      return { label: "Expired", tone: "neutral" };
    case "refunded":
      return { label: "Refunded", tone: "neutral" };
    default:
      return { label: String(status), tone: "neutral" };
  }
}

export const PAYMENT_BADGE_CLASS: Record<PaymentBadgeTone, string> = {
  success: "border-transparent bg-emerald-100 text-emerald-800",
  pending: "border-transparent bg-amber-100 text-amber-800",
  failed: "border-transparent bg-red-100 text-red-800",
  neutral: "border-transparent bg-muted text-muted-foreground",
};
