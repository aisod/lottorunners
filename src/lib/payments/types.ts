/**
 * Payment provider contract. Implementations run on the server (Cloudflare Worker): they may use
 * `fetch` and Web Crypto only, and provider keys come from Worker secrets, never `VITE_*`.
 * See docs/PAYMENTS-PAYTODAY-PLAN.md.
 */

export type PaymentType = "full" | "first_half" | "second_half";

/** Status of a row in `public.payments`. */
export type PaymentStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "refunded"
  | "expired";

export interface PaymentCustomer {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

export interface CreatePaymentInput {
  /** Our reference; sent to the provider as the invoice number. */
  ref: string;
  amountNad: number;
  customer: PaymentCustomer;
  /** Where the provider sends the customer back. Its query string is never trusted. */
  returnUrl: string;
}

export interface CreatePaymentResult {
  providerToken: string;
  paymentUrl: string;
}

/** What the provider says about a payment when the server looks it up. */
export type ProviderPaymentStatus = "paid" | "pending" | "failed";

export interface LookupPaymentResult {
  status: ProviderPaymentStatus;
  /** Amount the provider says was paid, in N$. Required before a payment can be completed. */
  amountNad?: number;
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  lookupPayment(providerToken: string): Promise<LookupPaymentResult>;
}

/** Thrown when a provider is missing configuration or a behaviour is not confirmed yet. */
export class PaymentProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderNotConfiguredError";
  }
}

/** Thrown when a provider call fails or returns something we cannot use. */
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
