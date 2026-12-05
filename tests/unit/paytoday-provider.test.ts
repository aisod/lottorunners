import { describe, expect, it } from "vitest";
import {
  createPayTodayProvider,
  decodeJwtPayload,
  PAYTODAY_SDK_VERSION,
} from "@/lib/payments/paytoday-provider";
import { PaymentProviderError, PaymentProviderNotConfiguredError } from "@/lib/payments/types";

const CONFIG = { shopHandle: "test-handle", shopKey: "test-shop-key" };
const INPUT = {
  ref: "job-1_full_errand_1",
  amountNad: 300,
  customer: {
    firstName: "Ama",
    lastName: "Customer",
    email: "customer@test.local",
    phone: "+264810000000",
  },
  returnUrl: "https://app.test/payments/return",
};

function base64Url(value: string): string {
  const binary = String.fromCharCode(...new TextEncoder().encode(value));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Unsigned test JWT; the adapter only decodes payloads for now. */
function fakeJwt(payload: unknown): string {
  return `${base64Url(JSON.stringify({ alg: "none" }))}.${base64Url(JSON.stringify(payload))}.sig`;
}

type Call = { url: string; init: RequestInit };

function fakeFetch(responses: Response[]) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    return next;
  }) as typeof fetch;
  return { fn, calls };
}

describe("PayToday provider", () => {
  it("refuses to start without a shop handle and key", () => {
    expect(() => createPayTodayProvider({ shopHandle: "", shopKey: "x" })).toThrow(
      PaymentProviderNotConfiguredError,
    );
    expect(() => createPayTodayProvider({ shopHandle: "x", shopKey: " " })).toThrow(
      PaymentProviderNotConfiguredError,
    );
  });

  it("gets an access token, then creates a payment intent with the Bearer token", async () => {
    const { fn, calls } = fakeFetch([
      new Response(fakeJwt({ data: { authorization: { access_token: "access-123" } } })),
      new Response(
        fakeJwt({ payment_url: "https://pay.example/checkout/abc", payment_token: "tok-abc" }),
      ),
    ]);
    const provider = createPayTodayProvider({ ...CONFIG, fetch: fn });

    const result = await provider.createPayment(INPUT);
    expect(result).toEqual({
      providerToken: "tok-abc",
      paymentUrl: "https://pay.example/checkout/abc",
    });

    expect(calls[0].url).toBe("https://admin.today.com.na/web/configuration/intent/");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      v: PAYTODAY_SDK_VERSION,
      handle: "test-handle",
      key: "test-shop-key",
    });

    expect(calls[1].url).toBe("https://admin.today.com.na/web/create/payment/intent/");
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer access-123",
    );
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      amount: 300,
      invoice_number: INPUT.ref,
      return_url: INPUT.returnUrl,
      first_name: "Ama",
      last_name: "Customer",
      email: "customer@test.local",
      phone_number: "+264810000000",
    });
  });

  it("accepts a JWT wrapped in a JSON object", async () => {
    const { fn } = fakeFetch([
      new Response(
        JSON.stringify({ token: fakeJwt({ data: { authorization: { access_token: "a" } } }) }),
      ),
      new Response(JSON.stringify(fakeJwt({ payment_url: "https://p", token: "t" }))),
    ]);
    const provider = createPayTodayProvider({ ...CONFIG, fetch: fn });
    expect(await provider.createPayment(INPUT)).toEqual({
      providerToken: "t",
      paymentUrl: "https://p",
    });
  });

  it("fails on an HTTP error without leaking the response body", async () => {
    const { fn } = fakeFetch([new Response("secret details", { status: 401 })]);
    const provider = createPayTodayProvider({ ...CONFIG, fetch: fn });
    const error = await provider.createPayment(INPUT).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PaymentProviderError);
    expect((error as Error).message).toMatch(/HTTP 401/);
    expect((error as Error).message).not.toMatch(/secret/);
  });

  it("fails when no access token or payment token comes back", async () => {
    const noAccess = fakeFetch([new Response(fakeJwt({ data: {} }))]);
    await expect(
      createPayTodayProvider({ ...CONFIG, fetch: noAccess.fn }).createPayment(INPUT),
    ).rejects.toThrow(/access token/);

    const noToken = fakeFetch([
      new Response(fakeJwt({ data: { authorization: { access_token: "a" } } })),
      new Response(fakeJwt({ payment_url: "https://p" })),
    ]);
    await expect(
      createPayTodayProvider({ ...CONFIG, fetch: noToken.fn }).createPayment(INPUT),
    ).rejects.toThrow(/payment token/);
  });

  it("refuses to look up a payment until the response format is documented", async () => {
    const { fn, calls } = fakeFetch([]);
    const provider = createPayTodayProvider({ ...CONFIG, fetch: fn });
    await expect(provider.lookupPayment("tok-abc")).rejects.toThrow(
      PaymentProviderNotConfiguredError,
    );
    expect(calls).toHaveLength(0);
  });

  it("decodes base64url JWT payloads and rejects anything else", () => {
    expect(decodeJwtPayload(fakeJwt({ a: "é?>" }))).toEqual({ a: "é?>" });
    expect(() => decodeJwtPayload("not-a-jwt")).toThrow(PaymentProviderError);
    expect(() => decodeJwtPayload("a.!!!.c")).toThrow(PaymentProviderError);
  });
});
