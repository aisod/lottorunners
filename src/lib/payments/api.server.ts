import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiError, requireApiUser } from "@/lib/api-user.server";
import {
  buildPaymentCaller,
  handleCreatePayment,
  handleVerifyPayment,
  parseCreatePaymentInput,
  parseRefInput,
} from "./payment-handlers";
import { createPaymentService, PaymentError } from "./payment-service";
import { getPaymentProvider, isMockPaymentsMode, PAYTODAY_LIVE_ENABLED } from "./provider.server";
import { createSupabasePaymentsStore, fetchCallerProfile } from "./supabase-repository.server";
import { handleProductPayment } from "./product-api.server";

// Same per-worker lifecycle as the maps API. Limit both operations together.
const usage = new Map<string, { until: number; count: number }>();
function allow(id: string) {
  const now = Date.now();
  for (const [key, entry] of usage) {
    if (entry.until > now) break;
    usage.delete(key);
  }
  const entry = usage.get(id) ?? { until: now + 60_000, count: 0 };
  usage.set(id, entry);
  return ++entry.count <= 30;
}

async function readPaymentBody(request: Request): Promise<unknown> {
  const limit = 2048;
  if (!request.body || Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

async function readInput(request: Request, operation: string) {
  const body = await readPaymentBody(request);
  if (body === null || typeof body !== "object") return null;
  const parsed = operation === "create" ? parseCreatePaymentInput(body) : parseRefInput(body);
  return Object.keys(body).length === Object.keys(parsed).length ? parsed : null;
}

export function checkoutAvailable() {
  if (!isMockPaymentsMode()) return PAYTODAY_LIVE_ENABLED;
  // Never write mock payments into a hosted database from a development build.
  try {
    const host = new URL(process.env.SUPABASE_URL ?? "").hostname;
    return ["localhost", "127.0.0.1", "[::1]"].includes(host);
  } catch {
    return false;
  }
}

export async function handlePaymentRequest(request: Request, operation: string) {
  const user = await requireApiUser(request, true);
  if (user instanceof Response) return user;
  if (!allow(user.id)) return apiError(429, "Too many requests. Try again in a minute.");
  if (operation === "product") {
    if (!checkoutAvailable()) return apiError(503, "Online payments are switched off.");
    return handleProductPayment(
      user,
      new URL(request.url).origin,
      await readPaymentBody(request).catch(() => null),
    );
  }
  if (operation !== "create" && operation !== "verify") return apiError(404, "Unknown operation.");
  const input = await readInput(request, operation).catch(() => null);
  if (!input) return apiError(400, "Invalid payment request.");
  if (!checkoutAvailable()) return apiError(503, "Online payments are switched off.");

  try {
    const client = supabaseAdmin as unknown as SupabaseClient;
    const profile = await fetchCallerProfile(client, user.id);
    // These endpoints serve customers. Admin visibility does not confer ownership.
    const caller = buildPaymentCaller(user.email, { ...profile, roles: [] });
    const store = createSupabasePaymentsStore(client);
    const service = createPaymentService({ provider: getPaymentProvider(), repository: store });
    const result =
      operation === "create"
        ? await handleCreatePayment(caller, input, {
            store,
            service,
            origin: new URL(request.url).origin,
          })
        : await handleVerifyPayment(caller, input, { store, service });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof PaymentError) {
      const status =
        error.code === "not_job_owner" ? 403 : error.code.endsWith("_not_found") ? 404 : 409;
      return apiError(status, error.message);
    }
    return apiError(
      503,
      "Payment service unavailable. Check your payment history before retrying.",
    );
  }
}
