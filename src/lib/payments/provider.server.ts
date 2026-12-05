import {
  createMockPaymentProvider,
  isMockPaymentsAllowed,
  type MockPaymentProvider,
  type MockPaymentStore,
} from "./mock-provider";
import { createPayTodayProvider } from "./paytoday-provider";
import { PaymentProviderNotConfiguredError, type PaymentProvider } from "./types";

/**
 * SERVER ONLY. Chooses the payment provider.
 * - development / test: the in-process mock (no money moves).
 * - anything else: PayToday from Worker secrets PAYTODAY_SHOP_HANDLE / PAYTODAY_SHOP_KEY. Live
 *   PayToday payments stay switched off until its lookup response is documented, because a
 *   payment we cannot verify would leave a paying customer stuck (see paytoday-provider.ts).
 */

/** Flip only once PayToday lookupPayment is implemented and tested. */
export const PAYTODAY_LIVE_ENABLED = false;

/**
 * Mode the mock checks. The Vite mode decides; a NODE_ENV of anything other than development /
 * test (e.g. "production" in a Worker build) vetoes it.
 */
export function resolvePaymentsMode(
  viteMode: string | undefined,
  nodeEnv: string | undefined,
): string | undefined {
  if (!isMockPaymentsAllowed(viteMode)) return viteMode;
  if (nodeEnv !== undefined && nodeEnv !== "" && !isMockPaymentsAllowed(nodeEnv)) return nodeEnv;
  return viteMode;
}

function readNodeEnv(): string | undefined {
  return typeof process !== "undefined" ? process.env?.NODE_ENV : undefined;
}

/** Runtime mode of this server build. */
export function currentPaymentsMode(): string | undefined {
  return resolvePaymentsMode(import.meta.env.MODE, readNodeEnv());
}

export function isMockPaymentsMode(): boolean {
  return isMockPaymentsAllowed(currentPaymentsMode());
}

type GlobalWithMockStore = typeof globalThis & {
  __lottoRunnersMockPaymentStore?: MockPaymentStore;
};

/**
 * The one mock store for this process. The dev server is a single Node process; keeping the Map
 * on globalThis means every server function (and HMR re-evaluation of this module) sees the same
 * payments. It is lost when the dev server restarts.
 */
export function getSharedMockPaymentStore(): MockPaymentStore {
  const holder = globalThis as GlobalWithMockStore;
  holder.__lottoRunnersMockPaymentStore ??= new Map();
  return holder.__lottoRunnersMockPaymentStore;
}

export interface SelectProviderOptions {
  mode: string | undefined;
  env: Record<string, string | undefined>;
  mockStore?: MockPaymentStore;
  payTodayLiveEnabled?: boolean;
}

export function selectPaymentProvider(options: SelectProviderOptions): PaymentProvider {
  if (isMockPaymentsAllowed(options.mode)) {
    return createMockPaymentProvider({ environment: options.mode, store: options.mockStore });
  }
  const shopHandle = options.env.PAYTODAY_SHOP_HANDLE ?? "";
  const shopKey = options.env.PAYTODAY_SHOP_KEY ?? "";
  // Throws PaymentProviderNotConfiguredError when the secrets are missing.
  const provider = createPayTodayProvider({ shopHandle, shopKey });
  if (!(options.payTodayLiveEnabled ?? PAYTODAY_LIVE_ENABLED)) {
    throw new PaymentProviderNotConfiguredError(
      "Online card payments are not switched on yet. Please pay your runner another way for now.",
    );
  }
  return provider;
}

/** Provider for this server process. */
export function getPaymentProvider(): PaymentProvider {
  const mode = currentPaymentsMode();
  return selectPaymentProvider({
    mode,
    env: typeof process !== "undefined" ? process.env : {},
    mockStore: isMockPaymentsAllowed(mode) ? getSharedMockPaymentStore() : undefined,
  });
}

/** The mock provider for the dev checkout page. Throws outside development / test. */
export function getMockPaymentProvider(): MockPaymentProvider {
  const mode = currentPaymentsMode();
  if (!isMockPaymentsAllowed(mode)) {
    throw new PaymentProviderNotConfiguredError("The test checkout is not available here.");
  }
  return createMockPaymentProvider({ environment: mode, store: getSharedMockPaymentStore() });
}
