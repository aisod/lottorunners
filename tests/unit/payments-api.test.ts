import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { handlePaymentRequest } from "@/lib/payments/api.server";
import { createPayment, verifyPayment } from "@/lib/payments/api-client";
import { handleMockCheckoutAction, handleGetMockCheckout } from "@/lib/payments/payment-handlers";
import { getMockPaymentProvider } from "@/lib/payments/provider.server";
import { MemoryPaymentRepository } from "../helpers/payments-memory-repository";
import { paymentClient, optionsFor, isCheckoutReturn } from "../../apps/mobile/src/payments";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "synthetic" } } }) },
  }),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getClaims } }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/payments/supabase-repository.server", () => ({
  createSupabasePaymentsStore: () => store,
  fetchCallerProfile: async () => ({ roles: ["admin"] }),
}));

const origin = "http://localhost:8080";
const email = "owner@example.test";
let store: MemoryPaymentRepository;
let seq = 0;
function signIn(address: string) {
  getClaims.mockResolvedValue({ data: { claims: { sub: String(++seq), email: address } } });
}
beforeEach(() => {
  getMockPaymentProvider().store.clear();
  vi.stubEnv("SUPABASE_URL", "http://localhost:54401");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture");
  store = new MemoryPaymentRepository();
  store.addJob({ id: "job", estimatedFare: 100.01, customerEmail: email, status: "pending" });
  signIn(email);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const send: typeof fetch = async (url, init) => {
  const req = new Request(String(url), init);
  return handlePaymentRequest(req, new URL(req.url).pathname.split("/").pop()!);
};
function post(path: string, body: unknown, auth = true) {
  return send(origin + "/api/payments/" + path, {
    method: "POST",
    headers: auth ? { authorization: "Bearer synthetic" } : {},
    body: JSON.stringify(body),
  });
}
const full = { jobId: "job", paymentType: "full" };

it("refuses signed-out or anonymous callers and claims missing an email", async () => {
  expect((await post("create", full, false)).status).toBe(401);
  expect((await post("verify", { ref: "abc" }, false)).status).toBe(401);
  expect(getClaims).not.toHaveBeenCalled();
  for (const claims of [{ sub: "a" }, { sub: "a", email, is_anonymous: true }]) {
    getClaims.mockResolvedValueOnce({ data: { claims } });
    expect((await post("create", full)).status).toBe(401);
  }
  expect(store.payments).toHaveLength(0);
});

it("refuses a different customer even with an admin profile", async () => {
  const response = await post("create", full);
  expect(response.status).toBe(200);
  const { ref } = await response.json();
  signIn("other@example.test");
  expect((await post("create", full)).status).toBe(403);
  expect((await post("verify", { ref })).status).toBe(404);
  expect(store.rawLookups.size).toBe(0);
});

it("checks current job ownership again before looking up an existing payment", async () => {
  const { ref } = await (await post("create", full)).json();
  store.jobs.get("job")!.customerEmail = "other@example.test";
  expect((await post("verify", { ref })).status).toBe(404);
  expect(store.rawLookups.size).toBe(0);
});

it("verifies a web checkout through the signed-in browser client", async () => {
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => send(origin + path, init));
  const { ref, paymentUrl } = await createPayment("job", "first_half");
  const token = new URL(paymentUrl, origin).searchParams.get("token");
  expect((await verifyPayment(ref)).status).toBe("pending");
  const { returnPath } = handleMockCheckoutAction(
    { token, outcome: "paid" },
    getMockPaymentProvider(),
  );
  const returned = new URL(returnPath, origin);
  expect(await verifyPayment(returned.searchParams.get("ref")!)).toMatchObject({
    ref,
    status: "completed",
    amountNad: 50.01,
  });
});

it("bounds input, rejects caller-supplied amounts and rate limits by subject", async () => {
  for (const body of [
    { ...full, amountNad: 1 },
    { ...full, email },
    { ...full, jobId: " ".repeat(3000) + "job" },
    {},
  ]) {
    expect((await post("create", body)).status).toBe(400);
  }
  for (let i = 4; i < 30; i++) expect((await post("verify", { ref: "absent" })).status).toBe(404);
  expect((await post("create", full)).status).toBe(429);
  signIn(email);
  expect((await post("verify", { ref: "absent" })).status).toBe(404);
  vi.stubEnv("SUPABASE_URL", "https://hosted.example.test");
  expect((await post("create", full)).status).toBe(503);
  expect(store.payments).toHaveLength(0);
});

it("ignores status hints, handles failed checkouts and verifies a full mock payment", async () => {
  const mock = getMockPaymentProvider();
  const first = await (await post("create", full)).json();
  expect(first.amountNad).toBe(100.01);
  const verify = async (ref: string) =>
    (
      await send(origin + "/api/payments/verify?status=success", {
        method: "POST",
        headers: { authorization: "Bearer synthetic" },
        body: JSON.stringify({ ref }),
      })
    ).json();
  expect((await verify(first.ref)).status).toBe("pending");
  handleMockCheckoutAction({ token: "mock_" + first.ref, outcome: "failed" }, mock);
  expect((await verify(first.ref)).status).toBe("failed");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(Date.now() + 1000));
  const retry = await (await post("create", full)).json();
  handleMockCheckoutAction({ token: "mock_" + retry.ref, outcome: "paid" }, mock);
  expect((await verify(retry.ref)).status).toBe("completed");
  expect((await verify(retry.ref)).status).toBe("completed");
  expect((await post("create", full)).status).toBe(409);
});

it("runs the phone client through both mock halves and verifies on return", async () => {
  const api = paymentClient(origin, "synthetic", send);
  const mock = getMockPaymentProvider();
  const job = store.jobs.get("job")!;
  const options = () => optionsFor({ ...job, fareNad: job.estimatedFare }, store.payments);
  expect(options()).toEqual(["full", "first_half"]);
  for (const type of ["first_half", "second_half"] as const) {
    const checkout = await api.create("job", type);
    const token = new URL(checkout.url).searchParams.get("token");
    expect(handleGetMockCheckout({ token }, mock).amountNad).toBe(
      type === "first_half" ? 50.01 : 50,
    );
    expect(await api.verify(checkout.ref)).toContain("pending");
    const { returnPath } = handleMockCheckoutAction({ token, outcome: "paid" }, mock);
    expect(isCheckoutReturn("https://other.example.test" + returnPath, checkout)).toBe(false);
    expect(isCheckoutReturn(origin + returnPath.replace("success", "failed"), checkout)).toBe(true);
    expect(await api.verify(checkout.ref)).toBe("Payment confirmed.");
    expect(options()).toEqual([]);
    if (type === "first_half") {
      await expect(api.create("job", "second_half")).rejects.toThrow();
      job.status = "completed";
      expect(options()).toEqual(["second_half"]);
    }
  }
});
