import {
  PaymentProviderError,
  PaymentProviderNotConfiguredError,
  type CreatePaymentInput,
  type CreatePaymentResult,
  type LookupPaymentResult,
  type PaymentProvider,
} from "./types";

/**
 * PayToday adapter skeleton. SERVER ONLY: the shop key and handle are Worker secrets and must
 * never reach browser code or a `VITE_*` variable.
 *
 * Built from the public JS SDK source (no REST reference exists yet), see
 * docs/PAYMENTS-PAYTODAY-PLAN.md. Everything marked TODO(paytoday-docs) is unconfirmed:
 * - request field names for the payment intent,
 * - whether amounts are N$ or cents,
 * - where the payment token sits in the create response,
 * - the lookup response format and its status values (lookupPayment refuses to run until known),
 * - whether responses are signed and what the Private Key is for (JWTs are decoded, not verified).
 */

export const PAYTODAY_BASE_URL = "https://admin.today.com.na";
export const PAYTODAY_SDK_VERSION = "12.12.2024";

export interface PayTodayConfig {
  shopHandle: string;
  shopKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** Decodes a JWT payload without verifying it. TODO(paytoday-docs): verify once the key is known. */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.trim().split(".");
  if (parts.length !== 3) throw new PaymentProviderError("PayToday response is not a JWT.");
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  try {
    const json = new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
    const payload: unknown = JSON.parse(json);
    if (!payload || typeof payload !== "object") throw new Error("payload is not an object");
    return payload as Record<string, unknown>;
  } catch (error) {
    throw new PaymentProviderError("PayToday JWT payload could not be decoded.", error);
  }
}

/**
 * The SDK treats responses as JWTs. Accept a bare JWT, a JSON string holding one, or a JSON
 * object with a `token` field. TODO(paytoday-docs): narrow to the real shape.
 */
function payloadFromResponseBody(body: string): Record<string, unknown> {
  const text = body.trim();
  if (text.startsWith("{") || text.startsWith('"')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new PaymentProviderError("PayToday returned invalid JSON.", error);
    }
    if (typeof parsed === "string") return decodeJwtPayload(parsed);
    if (parsed && typeof parsed === "object") {
      const token = (parsed as Record<string, unknown>).token;
      if (typeof token === "string") return decodeJwtPayload(token);
    }
    throw new PaymentProviderError("PayToday response did not contain a token.", parsed);
  }
  return decodeJwtPayload(text);
}

function readString(source: unknown, path: string[]): string | undefined {
  let current: unknown = source;
  for (const key of path) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === "string" && current.trim() !== "" ? current : undefined;
}

export function createPayTodayProvider(config: PayTodayConfig): PaymentProvider {
  if (!config.shopHandle?.trim() || !config.shopKey?.trim()) {
    throw new PaymentProviderNotConfiguredError(
      "PayToday shop handle and key are not configured (set them as Worker secrets).",
    );
  }
  const baseUrl = (config.baseUrl ?? PAYTODAY_BASE_URL).replace(/\/$/, "");
  const doFetch = config.fetch ?? fetch;

  async function postJson(path: string, body: unknown, accessToken?: string) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const response = await doFetch(`${baseUrl}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new PaymentProviderError(`PayToday ${path} failed with HTTP ${response.status}.`, {
        status: response.status,
      });
    }
    return payloadFromResponseBody(text);
  }

  async function getAccessToken(): Promise<string> {
    const payload = await postJson("/web/configuration/intent/", {
      v: PAYTODAY_SDK_VERSION,
      handle: config.shopHandle,
      key: config.shopKey,
    });
    const accessToken = readString(payload, ["data", "authorization", "access_token"]);
    if (!accessToken) throw new PaymentProviderError("PayToday did not return an access token.");
    return accessToken;
  }

  return {
    name: "paytoday",

    async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
      const accessToken = await getAccessToken();
      // TODO(paytoday-docs): confirm field names and whether amount is N$ (assumed) or cents.
      const payload = await postJson(
        "/web/create/payment/intent/",
        {
          amount: Number(input.amountNad.toFixed(2)),
          invoice_number: input.ref,
          return_url: input.returnUrl,
          first_name: input.customer.firstName,
          last_name: input.customer.lastName,
          email: input.customer.email,
          phone_number: input.customer.phone ?? "",
        },
        accessToken,
      );

      const paymentUrl =
        readString(payload, ["payment_url"]) ?? readString(payload, ["data", "payment_url"]);
      // TODO(paytoday-docs): confirm where the lookup token is returned.
      const providerToken =
        readString(payload, ["payment_token"]) ??
        readString(payload, ["data", "payment_token"]) ??
        readString(payload, ["token"]);
      if (!paymentUrl) throw new PaymentProviderError("PayToday did not return a payment_url.");
      if (!providerToken) {
        throw new PaymentProviderError("PayToday did not return a payment token for lookup.");
      }
      return { providerToken, paymentUrl };
    },

    async lookupPayment(_providerToken: string): Promise<LookupPaymentResult> {
      // TODO(paytoday-docs): GET `${baseUrl}/web/payment/lookup/{token}/` with the Bearer token,
      // then map the confirmed status values and amount. Until PayToday documents the response,
      // refuse rather than guess: a guessed "paid" would release jobs that were never paid.
      throw new PaymentProviderNotConfiguredError(
        "PayToday payment lookup is not implemented until PayToday documents the response format.",
      );
    },
  };
}
