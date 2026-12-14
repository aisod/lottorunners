import {
  allowedPaymentTypes,
  callerOwnsJob,
  computeAmount,
  PaymentError,
  type PaymentJob,
  type PaymentRecord,
  type PaymentRepository,
  type PaymentService,
} from "./payment-service";
import type { MockPaymentProvider } from "./mock-provider";
import {
  PaymentProviderNotConfiguredError,
  type PaymentStatus,
  type PaymentType,
  type ProviderPaymentStatus,
} from "./types";

/**
 * Handler logic behind the payment server functions (payments.functions.ts). Plain functions
 * that take the verified caller, the raw input and their dependencies, so they can be unit
 * tested without TanStack Start or Supabase. The caller always comes from the verified JWT.
 */

/** The signed-in user, built on the server from verified claims and their profile row. */
export interface PaymentCaller {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  isAdmin: boolean;
}

/** A job the caller owns, with a short description for the list. */
export interface OwnedJobRow {
  job: PaymentJob;
  summary: string;
  createdAt: number | null;
}

/** Storage the handlers need on top of the payment-service repository. */
export interface PaymentsStore extends PaymentRepository {
  listPaymentsForCustomer(email: string): Promise<PaymentRecord[]>;
}

export interface PaymentHandlerDeps {
  service: PaymentService;
  store: PaymentsStore;
}

const PAYMENT_TYPES: readonly PaymentType[] = ["full", "first_half", "second_half"];
const MAX_ID_LENGTH = 200;
/** Newest owned jobs shown on the payments page (one payments query per job). */
const MAX_PAYABLE_JOBS = 30;

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function asRecord(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid request.");
  }
  return input as Record<string, unknown>;
}

function requireText(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== "string" || !value.trim() || value.length > MAX_ID_LENGTH) {
    throw new Error(`Invalid ${key}.`);
  }
  return value.trim();
}

export function parseCreatePaymentInput(input: unknown): {
  jobId: string;
  paymentType: PaymentType;
} {
  const source = asRecord(input);
  const jobId = requireText(source, "jobId");
  const paymentType = source.paymentType;
  if (typeof paymentType !== "string" || !PAYMENT_TYPES.includes(paymentType as PaymentType)) {
    throw new Error("Invalid paymentType.");
  }
  return { jobId, paymentType: paymentType as PaymentType };
}

export function parseRefInput(input: unknown): { ref: string } {
  return { ref: requireText(asRecord(input), "ref") };
}

export function parseTokenInput(input: unknown): { token: string } {
  return { token: requireText(asRecord(input), "token") };
}

export function parseMockCheckoutInput(input: unknown): {
  token: string;
  outcome: "paid" | "failed";
} {
  const source = asRecord(input);
  const token = requireText(source, "token");
  const outcome = source.outcome;
  if (outcome !== "paid" && outcome !== "failed") throw new Error("Invalid outcome.");
  return { token, outcome };
}

/** Builds the caller from verified claims and the profile row. No email → not signed in. */
export function buildPaymentCaller(
  claimsEmail: unknown,
  profile: { display_name?: string | null; phone?: string | null; roles?: string[] | null } | null,
): PaymentCaller {
  const email = typeof claimsEmail === "string" ? normalizeEmail(claimsEmail) : "";
  if (!email || !email.includes("@")) {
    throw new Error("Unauthorized: the session has no email address.");
  }
  const name = (profile?.display_name ?? "").trim() || email.split("@")[0];
  const [firstName, ...rest] = name.split(/\s+/);
  return {
    email,
    firstName,
    lastName: rest.join(" "),
    phone: profile?.phone?.trim() || undefined,
    isAdmin: Array.isArray(profile?.roles) && profile.roles.includes("admin"),
  };
}

/** `${origin}/payments/return?ref=...` */
export function buildReturnUrl(origin: string, ref: string): string {
  const url = new URL("/payments/return", origin);
  url.searchParams.set("ref", ref);
  return url.toString();
}

/** Payment as sent to the browser (no provider token or raw lookup data). */
export interface PaymentSummary {
  ref: string;
  jobId: string;
  paymentType: PaymentType;
  amountNad: number;
  status: PaymentStatus;
  provider: string;
  createdAt: string;
  verifiedAt: string | null;
}

export function toPaymentSummary(payment: PaymentRecord): PaymentSummary {
  return {
    ref: payment.ref,
    jobId: payment.jobId,
    paymentType: payment.paymentType,
    amountNad: payment.amountNad,
    status: payment.status,
    provider: payment.provider,
    createdAt: payment.createdAt.toISOString(),
    verifiedAt: payment.verifiedAt ? payment.verifiedAt.toISOString() : null,
  };
}

/**
 * Error text that is safe to show in the browser. Payment and configuration errors are written
 * for users; anything else (database, network) is logged on the server and replaced.
 */
export function toClientError(error: unknown): Error {
  if (error instanceof PaymentError || error instanceof PaymentProviderNotConfiguredError) {
    return new Error(error.message);
  }
  if (error instanceof Error && /^(Unauthorized|Invalid )/.test(error.message)) {
    return new Error(error.message);
  }
  console.error("[payments] unexpected error", error);
  return new Error("Something went wrong with the payment. Please try again.");
}

export async function handleCreatePayment(
  caller: PaymentCaller,
  input: unknown,
  deps: PaymentHandlerDeps & { origin: string },
): Promise<{ ref: string; paymentUrl: string; amountNad: number }> {
  const { jobId, paymentType } = parseCreatePaymentInput(input);
  const result = await deps.service.createPaymentForJob({
    jobId,
    paymentType,
    caller: {
      firstName: caller.firstName,
      lastName: caller.lastName,
      email: caller.email,
      phone: caller.phone,
    },
    returnUrl: (ref) => buildReturnUrl(deps.origin, ref),
  });
  return {
    ref: result.payment.ref,
    paymentUrl: result.paymentUrl,
    amountNad: result.payment.amountNad,
  };
}

/** Only the payment's customer or an admin may see or verify it; anyone else gets "not found". */
async function requireVisiblePayment(
  caller: PaymentCaller,
  ref: string,
  store: PaymentsStore,
): Promise<PaymentRecord> {
  const payment = await store.getPaymentByRef(ref);
  if (!payment || (normalizeEmail(payment.customerEmail) !== caller.email && !caller.isAdmin)) {
    throw new PaymentError("payment_not_found", "Payment not found.");
  }
  if (!caller.isAdmin) {
    const job = await store.getJob(payment.jobId);
    if (!job || !callerOwnsJob(job, caller.email)) {
      throw new PaymentError("payment_not_found", "Payment not found.");
    }
  }
  return payment;
}

export async function handleVerifyPayment(
  caller: PaymentCaller,
  input: unknown,
  deps: PaymentHandlerDeps,
): Promise<{ status: PaymentStatus; amountNad: number; jobId: string; ref: string }> {
  const { ref } = parseRefInput(input);
  await requireVisiblePayment(caller, ref, deps.store);
  const { payment } = await deps.service.verifyPayment(ref);
  return { status: payment.status, amountNad: payment.amountNad, jobId: payment.jobId, ref };
}

export async function handleListMyPayments(
  caller: PaymentCaller,
  deps: Pick<PaymentHandlerDeps, "store">,
): Promise<PaymentSummary[]> {
  const payments = await deps.store.listPaymentsForCustomer(caller.email);
  return payments
    .slice()
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map(toPaymentSummary);
}

export interface PayableJob {
  id: string;
  status: string;
  serviceType: string;
  summary: string;
  fareNad: number;
  createdAt: number | null;
  allowed: { paymentType: PaymentType; amountNad: number }[];
  paidTypes: PaymentType[];
}

/**
 * The caller's own jobs (as customer or business), newest first, with the payment types the
 * service would accept right now. `jobs` may include jobs the caller can merely see (admins,
 * runners); only owned jobs are returned.
 */
export async function handleListMyPayableJobs(
  caller: PaymentCaller,
  jobs: OwnedJobRow[],
  deps: Pick<PaymentHandlerDeps, "store">,
): Promise<PayableJob[]> {
  const owned = jobs
    .filter((row) => callerOwnsJob(row.job, caller.email))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, MAX_PAYABLE_JOBS);
  const result: PayableJob[] = [];
  for (const row of owned) {
    const payments = await deps.store.listPaymentsForJob(row.job.id);
    const allowed = allowedPaymentTypes(row.job, payments).map((paymentType) => ({
      paymentType,
      amountNad: computeAmount(row.job.estimatedFare, paymentType),
    }));
    result.push({
      id: row.job.id,
      status: row.job.status,
      serviceType: row.job.serviceType ?? "job",
      summary: row.summary,
      fareNad: row.job.estimatedFare,
      createdAt: row.createdAt,
      allowed,
      paidTypes: payments.filter((p) => p.status === "completed").map((p) => p.paymentType),
    });
  }
  return result;
}

/** Test checkout details for the dev-only mock checkout page. */
export function handleGetMockCheckout(
  input: unknown,
  mock: Pick<MockPaymentProvider, "get">,
): { ref: string; amountNad: number; status: ProviderPaymentStatus } {
  const { token } = parseTokenInput(input);
  const record = mock.get(token);
  if (!record) throw new Error("Invalid token: this test payment does not exist.");
  return { ref: record.ref, amountNad: record.amountNad, status: record.status };
}

/**
 * Marks a mock payment paid or failed, then returns where to send the browser: the return path
 * with `?status=` added the way PayToday does. The return page ignores that value and verifies.
 */
export function handleMockCheckoutAction(
  input: unknown,
  mock: Pick<MockPaymentProvider, "get" | "markPaid" | "markFailed">,
): { returnPath: string } {
  const { token, outcome } = parseMockCheckoutInput(input);
  const record = mock.get(token);
  if (!record) throw new Error("Invalid token: this test payment does not exist.");
  if (record.status !== "pending") {
    throw new Error("Invalid request: this test payment is already finished.");
  }
  if (outcome === "paid") mock.markPaid(token);
  else mock.markFailed(token);
  // Same-origin path only, so the page can never be turned into an open redirect.
  const url = new URL(record.returnUrl, "http://localhost");
  url.searchParams.set("status", outcome === "paid" ? "success" : "failed");
  return { returnPath: `${url.pathname}${url.search}` };
}
