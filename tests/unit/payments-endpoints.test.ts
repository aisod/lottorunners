import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockPaymentProvider, type MockPaymentProvider } from "@/lib/payments/mock-provider";
import { formatPaymentAmount, paymentStatusDisplay } from "@/lib/payments/payment-display";
import {
  buildPaymentCaller,
  buildReturnUrl,
  handleCreatePayment,
  handleGetMockCheckout,
  handleListMyPayableJobs,
  handleListMyPayments,
  handleMockCheckoutAction,
  handleVerifyPayment,
  parseCreatePaymentInput,
  parseMockCheckoutInput,
  toClientError,
  type OwnedJobRow,
  type PaymentCaller,
  type PaymentHandlerDeps,
  type PaymentsStore,
} from "@/lib/payments/payment-handlers";
import {
  allowedPaymentTypes,
  createPaymentService,
  PaymentError,
  type PaymentJob,
} from "@/lib/payments/payment-service";
import {
  getSharedMockPaymentStore,
  resolvePaymentsMode,
  selectPaymentProvider,
} from "@/lib/payments/provider.server";
import {
  createSupabasePaymentsStore,
  mapJobRow,
  mapOwnedJobRow,
  mapPaymentRow,
  type PaymentRow,
} from "@/lib/payments/supabase-repository.server";
import { PaymentProviderNotConfiguredError } from "@/lib/payments/types";
import { MemoryPaymentRepository } from "../helpers/payments-memory-repository";

const ORIGIN = "http://localhost:8080";

function caller(email: string, fields: Partial<PaymentCaller> = {}): PaymentCaller {
  return { email, firstName: "Test", lastName: "User", isAdmin: false, ...fields };
}

const OWNER = caller("customer@lr.test");
const STRANGER = caller("stranger@lr.test");
const ADMIN = caller("admin@lr.test", { isAdmin: true });

function job(fields: Partial<PaymentJob> = {}): PaymentJob {
  return {
    id: "job-1",
    status: "pending",
    estimatedFare: 250,
    customerEmail: "Customer@LR.test",
    serviceType: "errand",
    ...fields,
  };
}

class MemoryStore extends MemoryPaymentRepository implements PaymentsStore {
  async listPaymentsForCustomer(email: string) {
    return this.payments.filter((p) => p.customerEmail === email).map((p) => ({ ...p }));
  }
}

describe("provider selection", () => {
  it("uses the mock in development and test", () => {
    expect(selectPaymentProvider({ mode: "development", env: {} }).name).toBe("mock");
    expect(selectPaymentProvider({ mode: "test", env: {} }).name).toBe("mock");
  });

  it("refuses the mock in production and reports missing PayToday secrets", () => {
    expect(() => selectPaymentProvider({ mode: "production", env: {} })).toThrow(
      PaymentProviderNotConfiguredError,
    );
    expect(() => selectPaymentProvider({ mode: undefined, env: {} })).toThrow(
      /PayToday shop handle and key are not configured/,
    );
  });

  it("keeps live PayToday switched off even when the secrets are set", () => {
    const env = { PAYTODAY_SHOP_HANDLE: "shop", PAYTODAY_SHOP_KEY: "key" };
    expect(() => selectPaymentProvider({ mode: "production", env })).toThrow(/not switched on yet/);
    expect(selectPaymentProvider({ mode: "production", env, payTodayLiveEnabled: true }).name).toBe(
      "paytoday",
    );
  });

  it("lets a production NODE_ENV veto a development Vite mode", () => {
    expect(resolvePaymentsMode("development", "production")).toBe("production");
    expect(resolvePaymentsMode("development", undefined)).toBe("development");
    expect(resolvePaymentsMode("test", "test")).toBe("test");
    expect(resolvePaymentsMode("production", "development")).toBe("production");
  });

  it("shares one mock store across calls", () => {
    const store = getSharedMockPaymentStore();
    expect(getSharedMockPaymentStore()).toBe(store);
    const a = selectPaymentProvider({ mode: "test", env: {}, mockStore: store });
    const b = selectPaymentProvider({ mode: "test", env: {}, mockStore: store });
    expect((a as MockPaymentProvider).store).toBe((b as MockPaymentProvider).store);
  });
});

describe("repository mapping", () => {
  const row: PaymentRow = {
    id: "p1",
    job_id: "job-1",
    customer_email: "customer@lr.test",
    ref: "job-1_full_errand_1",
    payment_type: "full",
    amount_nad: "250.50",
    status: "completed",
    provider: "mock",
    provider_token: "mock_job-1_full_errand_1",
    attempts: null,
    verified_at: "2026-12-05T10:00:00.000Z",
    created_at: "2026-12-05T09:00:00.000Z",
  };

  it("maps a payments row, converting numeric strings and dates", () => {
    const record = mapPaymentRow(row);
    expect(record.amountNad).toBe(250.5);
    expect(record.attempts).toBe(0);
    expect(record.verifiedAt?.toISOString()).toBe("2026-12-05T10:00:00.000Z");
    expect(record.createdAt.toISOString()).toBe("2026-12-05T09:00:00.000Z");
    expect(record.jobId).toBe("job-1");
  });

  it("maps a marketplace job payload", () => {
    expect(
      mapJobRow({
        id: "job-9",
        payload: {
          status: "completed",
          estimatedFare: "120",
          customerEmail: "a@b.c",
          businessEmail: "",
          serviceType: "ride",
        },
      }),
    ).toEqual({
      id: "job-9",
      status: "completed",
      estimatedFare: 120,
      customerEmail: "a@b.c",
      customerId: undefined,
      businessEmail: undefined,
      businessId: undefined,
      serviceType: "ride",
    });
  });

  it("gives a zero fare for a missing fare and skips empty payloads", () => {
    expect(mapJobRow({ id: "x", payload: { status: "pending" } })?.estimatedFare).toBe(0);
    expect(mapJobRow({ id: "x", payload: null })).toBeNull();
    expect(mapJobRow({ id: "x", payload: [] })).toBeNull();
  });

  it("builds a route summary for the jobs list", () => {
    const owned = mapOwnedJobRow({
      id: "job-1",
      payload: { pickupAddress: "Maerua Mall", dropoffAddress: "Klein Windhoek", createdAt: 5 },
    });
    expect(owned?.summary).toBe("Maerua Mall → Klein Windhoek");
    expect(owned?.createdAt).toBe(5);
  });
});

/** Minimal PostgREST query-builder stand-in: records filters, resolves to the queued result. */
function fakeClient(results: { data: unknown; error: null | { message: string } }[]) {
  const calls: { table: string; ops: [string, unknown[]][] }[] = [];
  const client = {
    from(table: string) {
      const entry = { table, ops: [] as [string, unknown[]][] };
      calls.push(entry);
      const builder: Record<string, unknown> = {};
      for (const op of ["select", "update", "insert", "eq", "in", "lt", "order", "limit"]) {
        builder[op] = (...args: unknown[]) => {
          entry.ops.push([op, args]);
          return builder;
        };
      }
      const next = () => Promise.resolve(results.shift() ?? { data: null, error: null });
      builder.single = next;
      builder.maybeSingle = next;
      builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        next().then(resolve, reject);
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("supabase payments store", () => {
  it("transitions conditionally and returns null when no row matched", async () => {
    const { client, calls } = fakeClient([{ data: [], error: null }]);
    const store = createSupabasePaymentsStore(client);
    expect(await store.transitionStatus("p1", ["pending"], "failed")).toBeNull();
    expect(calls[0].ops).toContainEqual(["in", ["status", ["pending"]]]);
    expect(calls[0].ops).toContainEqual(["eq", ["id", "p1"]]);
  });

  it("increments attempts with a compare-and-set on the old value", async () => {
    const { client, calls } = fakeClient([
      { data: { attempts: 2 }, error: null },
      { data: [{ id: "p1" }], error: null },
    ]);
    await createSupabasePaymentsStore(client).recordLookup("p1", { ok: true });
    const update = calls[1].ops;
    expect(update).toContainEqual(["update", [{ attempts: 3, raw_lookup: { ok: true } }]]);
    expect(update).toContainEqual(["eq", ["attempts", 2]]);
  });

  it("throws on a database error", async () => {
    const { client } = fakeClient([{ data: null, error: { message: "boom" } }]);
    await expect(createSupabasePaymentsStore(client).getPaymentByRef("r")).rejects.toThrow(
      /getPaymentByRef failed: boom/,
    );
  });
});

describe("payment handlers", () => {
  let store: MemoryStore;
  let provider: MockPaymentProvider;
  let deps: PaymentHandlerDeps;

  beforeEach(() => {
    store = new MemoryStore();
    store.addJob(job());
    provider = createMockPaymentProvider({ environment: "test" });
    deps = { store, service: createPaymentService({ provider, repository: store }) };
  });

  it("creates a payment for the job owner with a return URL carrying the ref", async () => {
    const result = await handleCreatePayment(
      OWNER,
      { jobId: "job-1", paymentType: "full" },
      { ...deps, origin: ORIGIN },
    );
    expect(result.amountNad).toBe(250);
    expect(result.paymentUrl).toMatch(/^\/payments\/mock-checkout\?token=/);
    const record = provider.get(`mock_${result.ref}`);
    expect(record?.returnUrl).toBe(buildReturnUrl(ORIGIN, result.ref));
    expect(store.payments[0].customerEmail).toBe("customer@lr.test");
  });

  it("refuses a stranger paying for someone else's job", async () => {
    await expect(
      handleCreatePayment(
        STRANGER,
        { jobId: "job-1", paymentType: "full" },
        { ...deps, origin: ORIGIN },
      ),
    ).rejects.toMatchObject({ code: "not_job_owner" });
    expect(store.payments).toHaveLength(0);
  });

  it("lets the owner and an admin verify, but not a stranger", async () => {
    const { ref } = await handleCreatePayment(
      OWNER,
      { jobId: "job-1", paymentType: "full" },
      { ...deps, origin: ORIGIN },
    );
    await expect(handleVerifyPayment(STRANGER, { ref }, deps)).rejects.toMatchObject({
      code: "payment_not_found",
    });
    expect(store.rawLookups.size).toBe(0);

    expect((await handleVerifyPayment(OWNER, { ref }, deps)).status).toBe("pending");
    provider.markPaid(`mock_${ref}`);
    const verified = await handleVerifyPayment(ADMIN, { ref }, deps);
    expect(verified).toEqual({ status: "completed", amountNad: 250, jobId: "job-1", ref });
  });

  it("answers 'not found' for an unknown ref", async () => {
    await expect(handleVerifyPayment(OWNER, { ref: "nope" }, deps)).rejects.toBeInstanceOf(
      PaymentError,
    );
  });

  it("lists only the caller's payments, newest first", async () => {
    store.addPayment({
      jobId: "job-1",
      customerEmail: "customer@lr.test",
      ref: "old",
      paymentType: "first_half",
      amountNad: 125,
      provider: "mock",
      createdAt: new Date("2026-12-01T00:00:00Z"),
    });
    store.addPayment({
      jobId: "job-1",
      customerEmail: "customer@lr.test",
      ref: "new",
      paymentType: "full",
      amountNad: 250,
      provider: "mock",
      createdAt: new Date("2026-12-04T00:00:00Z"),
    });
    store.addPayment({
      jobId: "job-2",
      customerEmail: "stranger@lr.test",
      ref: "theirs",
      paymentType: "full",
      amountNad: 99,
      provider: "mock",
    });
    const list = await handleListMyPayments(OWNER, { store });
    expect(list.map((p) => p.ref)).toEqual(["new", "old"]);
    expect(list[0]).not.toHaveProperty("providerToken");
  });

  it("lists only owned jobs with the payment types allowed now", async () => {
    const rows: OwnedJobRow[] = [
      { job: job(), summary: "A → B", createdAt: 2 },
      { job: job({ id: "job-2", customerEmail: "stranger@lr.test" }), summary: "", createdAt: 3 },
      {
        job: job({ id: "job-3", status: "completed", businessEmail: "customer@lr.test" }),
        summary: "C → D",
        createdAt: 1,
      },
    ];
    const jobs = await handleListMyPayableJobs(OWNER, rows, { store });
    expect(jobs.map((j) => j.id)).toEqual(["job-1", "job-3"]);
    expect(jobs[0].allowed).toEqual([
      { paymentType: "full", amountNad: 250 },
      { paymentType: "first_half", amountNad: 125 },
    ]);
    // Completed without a paid first half: nothing can be paid.
    expect(jobs[1].allowed).toEqual([]);
  });
});

describe("allowedPaymentTypes", () => {
  it("offers the second half only after a paid first half on a completed job", () => {
    const paidFirst = {
      id: "p",
      jobId: "job-1",
      customerEmail: "c",
      ref: "r",
      paymentType: "first_half" as const,
      amountNad: 125,
      status: "completed" as const,
      provider: "mock",
      providerToken: null,
      attempts: 0,
      verifiedAt: null,
      createdAt: new Date(),
    };
    expect(allowedPaymentTypes(job({ status: "completed" }), [paidFirst])).toEqual(["second_half"]);
    expect(allowedPaymentTypes(job({ status: "pending" }), [paidFirst])).toEqual([]);
    expect(allowedPaymentTypes(job({ estimatedFare: 0 }), [])).toEqual([]);
  });
});

describe("input validation and caller", () => {
  it("rejects bad create input", () => {
    expect(() => parseCreatePaymentInput({ jobId: "j", paymentType: "all" })).toThrow();
    expect(() => parseCreatePaymentInput({ jobId: " ", paymentType: "full" })).toThrow();
    expect(() => parseCreatePaymentInput(null)).toThrow();
    expect(parseCreatePaymentInput({ jobId: " j ", paymentType: "full" })).toEqual({
      jobId: "j",
      paymentType: "full",
    });
    expect(() => parseMockCheckoutInput({ token: "t", outcome: "maybe" })).toThrow();
  });

  it("builds the caller from verified claims and the profile", () => {
    expect(
      buildPaymentCaller(" Customer@LR.test ", {
        display_name: "Ama Nangolo Shikongo",
        phone: "",
        roles: ["customer"],
      }),
    ).toEqual({
      email: "customer@lr.test",
      firstName: "Ama",
      lastName: "Nangolo Shikongo",
      phone: undefined,
      isAdmin: false,
    });
    expect(buildPaymentCaller("a@lr.test", { roles: ["admin"] }).isAdmin).toBe(true);
    expect(buildPaymentCaller("a@lr.test", null).firstName).toBe("a");
    expect(() => buildPaymentCaller(undefined, null)).toThrow(/Unauthorized/);
  });

  it("hides unexpected errors from the browser", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(toClientError(new Error("relation payments does not exist")).message).toBe(
      "Something went wrong with the payment. Please try again.",
    );
    expect(
      toClientError(new PaymentError("already_paid", "This job is already paid.")).message,
    ).toBe("This job is already paid.");
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("mock checkout handlers", () => {
  let provider: MockPaymentProvider;

  beforeEach(async () => {
    provider = createMockPaymentProvider({ environment: "test" });
    await provider.createPayment({
      ref: "ref-1",
      amountNad: 99.5,
      customer: { firstName: "A", lastName: "B", email: "a@b.c" },
      returnUrl: buildReturnUrl(ORIGIN, "ref-1"),
    });
  });

  it("shows the amount and ref for a known token", () => {
    expect(handleGetMockCheckout({ token: "mock_ref-1" }, provider)).toEqual({
      ref: "ref-1",
      amountNad: 99.5,
      status: "pending",
    });
    expect(() => handleGetMockCheckout({ token: "mock_nope" }, provider)).toThrow(/does not exist/);
  });

  it("marks paid and returns a same-origin return path with ?status", () => {
    const { returnPath } = handleMockCheckoutAction(
      { token: "mock_ref-1", outcome: "paid" },
      provider,
    );
    expect(returnPath).toBe("/payments/return?ref=ref-1&status=success");
    expect(provider.get("mock_ref-1")?.status).toBe("paid");
    expect(() =>
      handleMockCheckoutAction({ token: "mock_ref-1", outcome: "failed" }, provider),
    ).toThrow(/already finished/);
  });

  it("marks failed", () => {
    expect(
      handleMockCheckoutAction({ token: "mock_ref-1", outcome: "failed" }, provider).returnPath,
    ).toBe("/payments/return?ref=ref-1&status=failed");
  });
});

describe("payment display", () => {
  it("formats N$ with cents and maps statuses", () => {
    expect(formatPaymentAmount(1250.5)).toBe("N$ 1,250.50");
    expect(paymentStatusDisplay("completed")).toEqual({ label: "Paid", tone: "success" });
    expect(paymentStatusDisplay("processing").tone).toBe("pending");
  });
});
