import { beforeEach, describe, expect, it } from "vitest";
import { createMockPaymentProvider, type MockPaymentProvider } from "@/lib/payments/mock-provider";
import {
  buildRef,
  computeAmount,
  createPaymentService,
  PaymentError,
  type PaymentJob,
  type PaymentService,
} from "@/lib/payments/payment-service";
import type { PaymentProvider, PaymentType } from "@/lib/payments/types";
import { MemoryPaymentRepository } from "../helpers/payments-memory-repository";

const CUSTOMER = { firstName: "Ama", lastName: "Customer", email: "customer@test.local" };
const RETURN_URL = "https://app.test/payments/return";
const T0 = new Date("2026-12-05T10:00:00.000Z");

function job(fields: Partial<PaymentJob> = {}): PaymentJob {
  return {
    id: "job-1",
    status: "pending",
    estimatedFare: 300,
    customerEmail: CUSTOMER.email,
    serviceType: "errand",
    ...fields,
  };
}

describe("computeAmount", () => {
  it("charges the full fare for a full payment", () => {
    expect(computeAmount(300, "full")).toBe(300);
    expect(computeAmount(123.45, "full")).toBe(123.45);
  });

  it.each([
    [300, 150, 150],
    [100.01, 50.01, 50],
    [0.03, 0.02, 0.01],
    [123.45, 61.73, 61.72],
    [999.99, 500, 499.99],
  ])("splits N$%s into halves %s + %s that add up exactly", (fare, first, second) => {
    expect(computeAmount(fare, "first_half")).toBe(first);
    expect(computeAmount(fare, "second_half")).toBe(second);
    expect(Math.round(first * 100) + Math.round(second * 100)).toBe(Math.round(fare * 100));
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])("refuses a fare of %s", (fare) => {
    expect(() => computeAmount(fare, "full")).toThrow(PaymentError);
  });

  it("refuses a half that would round to zero", () => {
    expect(() => computeAmount(0.01, "second_half")).toThrow(/too small/);
  });
});

describe("buildRef", () => {
  it("uses bookingId_paymentType_bookingType_timestamp", () => {
    expect(buildRef("job-1", "first_half", "errand", T0)).toBe(
      `job-1_first_half_errand_${T0.getTime()}`,
    );
  });

  it("replaces characters that are not letters, digits or dashes in the job id and type", () => {
    expect(buildRef("job 1/x_y", "full", "", T0)).toBe(`job-1-x-y_full_unknown_${T0.getTime()}`);
  });
});

describe("payment service", () => {
  let now: Date;
  let repository: MemoryPaymentRepository;
  let provider: MockPaymentProvider;
  let service: PaymentService;

  beforeEach(() => {
    now = T0;
    repository = new MemoryPaymentRepository(() => now);
    provider = createMockPaymentProvider({ environment: "test" });
    service = createPaymentService({ provider, repository, now: () => now });
  });

  async function pay(paymentType: PaymentType, caller = CUSTOMER) {
    return service.createPaymentForJob({
      jobId: "job-1",
      paymentType,
      caller,
      returnUrl: RETURN_URL,
    });
  }

  async function payAndComplete(paymentType: PaymentType) {
    const created = await pay(paymentType);
    provider.markPaid(created.payment.providerToken!);
    return service.verifyPayment(created.payment.ref);
  }

  describe("createPaymentForJob", () => {
    it("expires a checkout abandoned for 30 minutes when the customer returns", async () => {
      repository.addJob(job());
      const created = await pay("full");
      now = new Date(T0.getTime() + 30 * 60_000);
      expect((await service.verifyPayment(created.payment.ref)).payment.status).toBe("expired");
    });

    it("does not settle a pending full checkout after a first half settles", async () => {
      repository.addJob(job());
      const full = await pay("full");
      await payAndComplete("first_half");
      provider.markPaid(full.payment.providerToken!);
      await expect(service.verifyPayment(full.payment.ref)).rejects.toMatchObject({
        code: "already_paid",
      });
    });

    it("creates a pending payment with a server-computed amount and returns the checkout URL", async () => {
      repository.addJob(job());
      const result = await pay("full");

      expect(result.payment).toMatchObject({
        jobId: "job-1",
        customerEmail: CUSTOMER.email,
        paymentType: "full",
        amountNad: 300,
        status: "pending",
        provider: "mock",
        ref: `job-1_full_errand_${T0.getTime()}`,
      });
      expect(result.paymentUrl).toBe(
        `/payments/mock-checkout?token=mock_job-1_full_errand_${T0.getTime()}`,
      );
      expect(repository.payments[0].providerToken).toBe(result.payment.providerToken);
    });

    it("lets a business owner pay for their business job", async () => {
      repository.addJob(
        job({ customerEmail: undefined, businessEmail: "Biz@Test.Local", status: "pending" }),
      );
      const result = await pay("full", { ...CUSTOMER, email: "biz@test.local" });
      expect(result.payment.customerEmail).toBe("biz@test.local");
    });

    it("refuses a job that does not exist", async () => {
      await expect(pay("full")).rejects.toMatchObject({ code: "job_not_found" });
    });

    it("refuses someone who does not own the job", async () => {
      repository.addJob(job());
      await expect(
        pay("full", { ...CUSTOMER, email: "stranger@test.local" }),
      ).rejects.toMatchObject({ code: "not_job_owner" });
      expect(repository.payments).toHaveLength(0);
    });

    it("refuses a caller with no email", async () => {
      repository.addJob(job({ customerEmail: "" }));
      await expect(pay("full", { ...CUSTOMER, email: "" })).rejects.toMatchObject({
        code: "not_job_owner",
      });
    });

    it.each(["accepted", "in_progress", "completed", "cancelled"])(
      "refuses a full or first-half payment once the job is %s",
      async (status) => {
        repository.addJob(job({ status }));
        await expect(pay("full")).rejects.toMatchObject({ code: "payment_not_allowed" });
        await expect(pay("first_half")).rejects.toMatchObject({ code: "payment_not_allowed" });
      },
    );

    it("refuses the second half before the job is completed", async () => {
      repository.addJob(job());
      await payAndComplete("first_half");
      repository.addJob(job({ status: "in_progress" }));
      await expect(pay("second_half")).rejects.toMatchObject({ code: "payment_not_allowed" });
    });

    it("refuses the second half when the first half was never paid", async () => {
      repository.addJob(job({ status: "completed" }));
      await expect(pay("second_half")).rejects.toMatchObject({ code: "payment_not_allowed" });
    });

    it("allows the second half after the first half is paid and the job is completed", async () => {
      repository.addJob(job({ estimatedFare: 100.01 }));
      const first = await payAndComplete("first_half");
      expect(first.payment.amountNad).toBe(50.01);

      repository.addJob(job({ estimatedFare: 100.01, status: "completed" }));
      now = new Date(T0.getTime() + 60_000);
      const second = await pay("second_half");
      expect(second.payment.amountNad).toBe(50);
    });

    it("refuses a second full payment once one is completed", async () => {
      repository.addJob(job());
      await payAndComplete("full");
      now = new Date(T0.getTime() + 1000);
      await expect(pay("full")).rejects.toMatchObject({ code: "already_paid" });
    });

    it("refuses halves after a full payment, and a full payment after the first half", async () => {
      repository.addJob(job());
      await payAndComplete("first_half");
      now = new Date(T0.getTime() + 1000);
      await expect(pay("first_half")).rejects.toMatchObject({ code: "already_paid" });
      await expect(pay("full")).rejects.toMatchObject({ code: "payment_not_allowed" });
    });

    it("allows a retry while an earlier attempt is still pending", async () => {
      repository.addJob(job());
      await pay("full");
      now = new Date(T0.getTime() + 1000);
      await pay("full");
      expect(repository.payments.map((p) => p.status)).toEqual(["pending", "pending"]);
    });

    it("marks the row failed and rethrows when the provider call fails", async () => {
      repository.addJob(job());
      const failing: PaymentProvider = {
        name: "broken",
        createPayment: async () => {
          throw new Error("provider down");
        },
        lookupPayment: async () => ({ status: "pending", raw: null }),
      };
      const broken = createPaymentService({ provider: failing, repository, now: () => now });
      await expect(
        broken.createPaymentForJob({
          jobId: "job-1",
          paymentType: "full",
          caller: CUSTOMER,
          returnUrl: RETURN_URL,
        }),
      ).rejects.toThrow("provider down");
      expect(repository.payments[0].status).toBe("failed");
    });
  });

  describe("verifyPayment", () => {
    beforeEach(() => repository.addJob(job()));

    it("completes a payment only when the provider says paid with the same amount", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!);
      now = new Date(T0.getTime() + 5000);

      const result = await service.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "completed", changed: true });
      expect(result.payment.status).toBe("completed");
      expect(result.payment.verifiedAt).toEqual(now);
      expect(repository.payments[0].attempts).toBe(1);
    });

    it("is idempotent: a second verify changes nothing and does not look up again", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!);
      await service.verifyPayment(created.payment.ref);

      const again = await service.verifyPayment(created.payment.ref);
      expect(again).toMatchObject({ outcome: "already_completed", changed: false });
      expect(repository.payments[0].attempts).toBe(1);
    });

    it("does not complete when the paid amount differs", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!, 299.99);

      const result = await service.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "amount_mismatch", changed: false });
      expect(repository.payments[0].status).toBe("pending");
    });

    it("does not complete when the provider reports paid without an amount", async () => {
      const created = await pay("full");
      const noAmount: PaymentProvider = {
        ...provider,
        lookupPayment: async () => ({ status: "paid", raw: {} }),
      };
      const svc = createPaymentService({ provider: noAmount, repository, now: () => now });
      const result = await svc.verifyPayment(created.payment.ref);
      expect(result.outcome).toBe("amount_mismatch");
      expect(repository.payments[0].status).toBe("pending");
    });

    it("leaves a payment pending while the provider says pending", async () => {
      const created = await pay("full");
      const result = await service.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "pending", changed: false });
      expect(repository.payments[0]).toMatchObject({ status: "pending", attempts: 1 });
    });

    it("marks a payment failed when the provider says failed", async () => {
      const created = await pay("full");
      provider.markFailed(created.payment.providerToken!);
      const result = await service.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "failed", changed: true });
      expect(repository.payments[0].status).toBe("failed");
    });

    it("never reopens an expired or failed payment, even if the provider later says paid", async () => {
      const created = await pay("full");
      await repository.transitionStatus(created.payment.id, ["pending"], "expired");
      provider.markPaid(created.payment.providerToken!);

      const result = await service.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "closed", changed: false });
      expect(repository.payments[0].status).toBe("expired");
    });

    it("reports a race where another request completed the payment first", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!);
      const racing: PaymentProvider = {
        ...provider,
        lookupPayment: async (token) => {
          const lookup = await provider.lookupPayment(token);
          await repository.transitionStatus(created.payment.id, ["pending"], "completed");
          return lookup;
        },
      };
      const svc = createPaymentService({ provider: racing, repository, now: () => now });
      const result = await svc.verifyPayment(created.payment.ref);
      expect(result).toMatchObject({ outcome: "already_completed", changed: false });
    });

    it("refuses an unknown reference", async () => {
      await expect(service.verifyPayment("nope")).rejects.toMatchObject({
        code: "payment_not_found",
      });
    });

    it("propagates a provider that is not configured instead of guessing", async () => {
      const created = await pay("full");
      const notReady: PaymentProvider = {
        ...provider,
        lookupPayment: async () => {
          throw new Error("not configured");
        },
      };
      const svc = createPaymentService({ provider: notReady, repository, now: () => now });
      await expect(svc.verifyPayment(created.payment.ref)).rejects.toThrow("not configured");
      expect(repository.payments[0].status).toBe("pending");
    });
  });

  describe("expireStale", () => {
    beforeEach(() => repository.addJob(job()));

    it("expires unpaid pending payments older than 30 minutes and keeps newer ones", async () => {
      const old = await pay("full");
      now = new Date(T0.getTime() + 20 * 60_000);
      const recent = await pay("full");

      now = new Date(T0.getTime() + 31 * 60_000);
      const result = await service.expireStale(now);

      expect(result.expired).toEqual([old.payment.ref]);
      expect(repository.payments.find((p) => p.ref === recent.payment.ref)?.status).toBe("pending");
    });

    it("completes a stale payment the provider says was paid instead of expiring it", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!);
      const result = await service.expireStale(new Date(T0.getTime() + 31 * 60_000));
      expect(result.completed).toEqual([created.payment.ref]);
      expect(repository.payments[0].status).toBe("completed");
    });

    it("skips a payment it cannot look up rather than expiring it", async () => {
      const created = await pay("full");
      const notReady: PaymentProvider = {
        ...provider,
        lookupPayment: async () => {
          throw new Error("lookup unavailable");
        },
      };
      const svc = createPaymentService({ provider: notReady, repository, now: () => now });
      const result = await svc.expireStale(new Date(T0.getTime() + 31 * 60_000));
      expect(result.skipped).toEqual([{ ref: created.payment.ref, reason: "lookup unavailable" }]);
      expect(repository.payments[0].status).toBe("pending");
    });

    it("skips a stale payment whose paid amount does not match", async () => {
      const created = await pay("full");
      provider.markPaid(created.payment.providerToken!, 1);
      const result = await service.expireStale(new Date(T0.getTime() + 31 * 60_000));
      expect(result.skipped).toEqual([{ ref: created.payment.ref, reason: "amount_mismatch" }]);
      expect(repository.payments[0].status).toBe("pending");
    });

    it("expires a stale row that never got a provider token", async () => {
      const row = repository.addPayment({
        jobId: "job-1",
        customerEmail: CUSTOMER.email,
        ref: "orphan",
        paymentType: "full",
        amountNad: 300,
        provider: "mock",
      });
      const result = await service.expireStale(new Date(T0.getTime() + 31 * 60_000));
      expect(result.expired).toEqual([row.ref]);
    });
  });
});
