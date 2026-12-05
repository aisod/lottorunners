import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildPaymentCaller,
  handleCreatePayment,
  handleGetMockCheckout,
  handleListMyPayableJobs,
  handleListMyPayments,
  handleMockCheckoutAction,
  handleVerifyPayment,
  parseCreatePaymentInput,
  parseMockCheckoutInput,
  parseRefInput,
  parseTokenInput,
  toClientError,
  type PaymentCaller,
  type PaymentHandlerDeps,
} from "./payment-handlers";
import { createPaymentService } from "./payment-service";
import { getMockPaymentProvider, getPaymentProvider, isMockPaymentsMode } from "./provider.server";
import { attachSessionToken } from "./session-token.middleware";
import {
  createSupabasePaymentsStore,
  fetchCallerProfile,
  fetchVisibleJobs,
} from "./supabase-repository.server";

/**
 * Payment server functions. Every payment call is authenticated: the browser sends the Supabase
 * access token (attachSessionToken), the server verifies it (requireSupabaseAuth) and takes the
 * caller's email from the verified claims, never from the request body.
 * Server-only modules are used inside handlers only, so the client bundle never contains them.
 */

const authed = [attachSessionToken, requireSupabaseAuth] as const;

function adminClient(): SupabaseClient {
  // `payments` is not in the generated Database types yet.
  return supabaseAdmin as unknown as SupabaseClient;
}

async function loadCaller(context: {
  userId: string;
  claims: { email?: unknown };
}): Promise<PaymentCaller> {
  const profile = await fetchCallerProfile(adminClient(), context.userId);
  return buildPaymentCaller(context.claims.email, profile);
}

function paymentDeps(): PaymentHandlerDeps {
  const store = createSupabasePaymentsStore(adminClient());
  return {
    store,
    service: createPaymentService({ provider: getPaymentProvider(), repository: store }),
  };
}

function requestOrigin(): string {
  const request = getRequest();
  return new URL(request.url).origin;
}

async function run<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw toClientError(error);
  }
}

/** Whether payments run against the dev mock (for "test mode" labels). No secrets returned. */
export const getPaymentsMode = createServerFn({ method: "GET" }).handler(async () => ({
  testMode: isMockPaymentsMode(),
}));

export const createPayment = createServerFn({ method: "POST" })
  .middleware([...authed])
  .inputValidator(parseCreatePaymentInput)
  .handler(async ({ data, context }) =>
    run(async () => {
      const caller = await loadCaller(context);
      return handleCreatePayment(caller, data, { ...paymentDeps(), origin: requestOrigin() });
    }),
  );

export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([...authed])
  .inputValidator(parseRefInput)
  .handler(async ({ data, context }) =>
    run(async () => {
      const caller = await loadCaller(context);
      return handleVerifyPayment(caller, data, paymentDeps());
    }),
  );

export const listMyPayments = createServerFn({ method: "GET" })
  .middleware([...authed])
  .handler(async ({ context }) =>
    run(async () => {
      const caller = await loadCaller(context);
      return handleListMyPayments(caller, { store: createSupabasePaymentsStore(adminClient()) });
    }),
  );

export const listMyPayableJobs = createServerFn({ method: "GET" })
  .middleware([...authed])
  .handler(async ({ context }) =>
    run(async () => {
      const caller = await loadCaller(context);
      // Jobs come through the RLS-checked feed with the caller's own token.
      const jobs = await fetchVisibleJobs(context.supabase as unknown as SupabaseClient);
      return handleListMyPayableJobs(caller, jobs, {
        store: createSupabasePaymentsStore(adminClient()),
      });
    }),
  );

/** DEV ONLY: test checkout details. Throws outside development / test. */
export const getMockCheckout = createServerFn({ method: "POST" })
  .inputValidator(parseTokenInput)
  .handler(async ({ data }) =>
    run(async () => handleGetMockCheckout(data, getMockPaymentProvider())),
  );

/** DEV ONLY: pay or fail a test payment. Throws outside development / test. */
export const mockCheckoutAction = createServerFn({ method: "POST" })
  .inputValidator(parseMockCheckoutInput)
  .handler(async ({ data }) =>
    run(async () => handleMockCheckoutAction(data, getMockPaymentProvider())),
  );
