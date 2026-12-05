import { describe, expect, it } from "vitest";
import {
  createMockPaymentProvider,
  isMockPaymentsAllowed,
  mockProviderToken,
  type MockPaymentStore,
} from "@/lib/payments/mock-provider";
import { PaymentProviderError, PaymentProviderNotConfiguredError } from "@/lib/payments/types";

const INPUT = {
  ref: "job-1_full_errand_1",
  amountNad: 300,
  customer: { firstName: "Ama", lastName: "Customer", email: "customer@test.local" },
  returnUrl: "https://app.test/payments/return",
};

describe("mock payment provider", () => {
  it.each(["production", "staging", "", undefined])(
    "refuses to start when the environment is %s",
    (environment) => {
      expect(isMockPaymentsAllowed(environment)).toBe(false);
      expect(() => createMockPaymentProvider({ environment })).toThrow(
        PaymentProviderNotConfiguredError,
      );
    },
  );

  it.each(["development", "test"])("starts in %s", (environment) => {
    expect(createMockPaymentProvider({ environment }).name).toBe("mock");
  });

  it("creates a pending payment with a deterministic token and a local checkout URL", async () => {
    const provider = createMockPaymentProvider({ environment: "test" });
    const created = await provider.createPayment(INPUT);

    expect(created.providerToken).toBe(mockProviderToken(INPUT.ref));
    expect(created.paymentUrl).toBe("/payments/mock-checkout?token=mock_job-1_full_errand_1");
    expect(provider.get(created.providerToken)).toMatchObject({
      ref: INPUT.ref,
      amountNad: 300,
      status: "pending",
      returnUrl: INPUT.returnUrl,
    });
  });

  it("uses an injected store and checkout path", async () => {
    const store: MockPaymentStore = new Map();
    const provider = createMockPaymentProvider({
      environment: "development",
      store,
      checkoutPath: "/dev/pay",
    });
    const created = await provider.createPayment(INPUT);
    expect(created.paymentUrl.startsWith("/dev/pay?token=")).toBe(true);
    expect(store.has(created.providerToken)).toBe(true);
  });

  it("reports pending until marked, then paid with the requested amount", async () => {
    const provider = createMockPaymentProvider({ environment: "test" });
    const { providerToken } = await provider.createPayment(INPUT);

    expect(await provider.lookupPayment(providerToken)).toMatchObject({
      status: "pending",
      amountNad: undefined,
    });
    provider.markPaid(providerToken);
    expect(await provider.lookupPayment(providerToken)).toMatchObject({
      status: "paid",
      amountNad: 300,
    });
  });

  it("can report a different paid amount and a failure", async () => {
    const provider = createMockPaymentProvider({ environment: "test" });
    const { providerToken } = await provider.createPayment(INPUT);

    provider.markPaid(providerToken, 12.5);
    expect((await provider.lookupPayment(providerToken)).amountNad).toBe(12.5);
    provider.markFailed(providerToken);
    expect(await provider.lookupPayment(providerToken)).toMatchObject({
      status: "failed",
      amountNad: undefined,
    });
  });

  it("refuses a duplicate reference, a zero amount and an unknown token", async () => {
    const provider = createMockPaymentProvider({ environment: "test" });
    await provider.createPayment(INPUT);
    await expect(provider.createPayment(INPUT)).rejects.toThrow(PaymentProviderError);
    await expect(provider.createPayment({ ...INPUT, ref: "x", amountNad: 0 })).rejects.toThrow(
      /above zero/,
    );
    await expect(provider.lookupPayment("mock_missing")).rejects.toThrow(/Unknown mock payment/);
    expect(() => provider.markPaid("mock_missing")).toThrow(/Unknown mock payment/);
  });
});
