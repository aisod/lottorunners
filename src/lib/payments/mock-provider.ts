import {
  PaymentProviderError,
  PaymentProviderNotConfiguredError,
  type CreatePaymentInput,
  type CreatePaymentResult,
  type LookupPaymentResult,
  type PaymentProvider,
  type ProviderPaymentStatus,
} from "./types";

/**
 * Local stand-in for PayToday, for development and tests only. Nothing leaves the process:
 * payments live in an in-memory map and are marked paid or failed by tests or a dev page.
 */

export const MOCK_CHECKOUT_PATH = "/payments/mock-checkout";

export interface MockPaymentRecord {
  ref: string;
  amountNad: number;
  status: ProviderPaymentStatus;
  /** Amount the "customer" paid; defaults to the requested amount when marked paid. */
  paidAmountNad?: number;
  returnUrl: string;
}

export type MockPaymentStore = Map<string, MockPaymentRecord>;

export interface MockPaymentProviderOptions {
  /**
   * The runtime mode, e.g. `import.meta.env.MODE` or `process.env.NODE_ENV`. The mock only
   * works when this is exactly "development" or "test".
   */
  environment: string | undefined;
  /** Inject a store to share state with tests or the dev checkout page. */
  store?: MockPaymentStore;
  checkoutPath?: string;
}

export interface MockPaymentProvider extends PaymentProvider {
  readonly store: MockPaymentStore;
  markPaid(providerToken: string, paidAmountNad?: number): void;
  markFailed(providerToken: string): void;
  get(providerToken: string): MockPaymentRecord | undefined;
}

const ALLOWED_ENVIRONMENTS = new Set(["development", "test"]);

export function isMockPaymentsAllowed(environment: string | undefined): boolean {
  return environment !== undefined && ALLOWED_ENVIRONMENTS.has(environment);
}

/** Deterministic token for a reference, so tests and the dev page can predict it. */
export function mockProviderToken(ref: string): string {
  return `mock_${ref}`;
}

export function createMockPaymentProvider(
  options: MockPaymentProviderOptions,
): MockPaymentProvider {
  if (!isMockPaymentsAllowed(options.environment)) {
    throw new PaymentProviderNotConfiguredError(
      `The mock payment provider is only available in development or test (got "${
        options.environment ?? "undefined"
      }").`,
    );
  }

  const store: MockPaymentStore = options.store ?? new Map();
  const checkoutPath = options.checkoutPath ?? MOCK_CHECKOUT_PATH;

  function requireRecord(providerToken: string): MockPaymentRecord {
    const record = store.get(providerToken);
    if (!record) throw new PaymentProviderError(`Unknown mock payment token: ${providerToken}`);
    return record;
  }

  return {
    name: "mock",
    store,

    async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
      if (!input.ref) throw new PaymentProviderError("A payment reference is required.");
      if (!(input.amountNad > 0)) throw new PaymentProviderError("Amount must be above zero.");
      const providerToken = mockProviderToken(input.ref);
      if (store.has(providerToken)) {
        throw new PaymentProviderError(`Mock payment already exists for ref ${input.ref}`);
      }
      store.set(providerToken, {
        ref: input.ref,
        amountNad: input.amountNad,
        status: "pending",
        returnUrl: input.returnUrl,
      });
      const query = new URLSearchParams({ token: providerToken });
      return { providerToken, paymentUrl: `${checkoutPath}?${query.toString()}` };
    },

    async lookupPayment(providerToken: string): Promise<LookupPaymentResult> {
      const record = requireRecord(providerToken);
      return {
        status: record.status,
        amountNad: record.status === "paid" ? record.paidAmountNad : undefined,
        raw: { provider: "mock", token: providerToken, ...record },
      };
    },

    markPaid(providerToken: string, paidAmountNad?: number) {
      const record = requireRecord(providerToken);
      record.status = "paid";
      record.paidAmountNad = paidAmountNad ?? record.amountNad;
    },

    markFailed(providerToken: string) {
      const record = requireRecord(providerToken);
      record.status = "failed";
      record.paidAmountNad = undefined;
    },

    get(providerToken: string) {
      return store.get(providerToken);
    },
  };
}
