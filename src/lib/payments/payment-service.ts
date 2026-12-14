import type { PaymentCustomer, PaymentProvider, PaymentStatus, PaymentType } from "./types";

/**
 * Server-side payment orchestration. Pure: it talks to a provider and a repository passed in,
 * so it can be unit tested without Supabase. The caller identity must come from the verified
 * session on the server, never from the request body.
 */

export const PAYMENT_INTENT_TTL_MS = 30 * 60 * 1000;

export interface PaymentJob {
  id: string;
  status: string;
  estimatedFare: number;
  customerEmail?: string;
  customerId?: string;
  businessEmail?: string;
  businessId?: string;
  serviceType?: string;
}

export interface PaymentRecord {
  id: string;
  jobId: string;
  customerEmail: string;
  ref: string;
  paymentType: PaymentType;
  amountNad: number;
  status: PaymentStatus;
  provider: string;
  providerToken: string | null;
  attempts: number;
  verifiedAt: Date | null;
  createdAt: Date;
}

export interface NewPaymentRecord {
  jobId: string;
  customerEmail: string;
  ref: string;
  paymentType: PaymentType;
  amountNad: number;
  provider: string;
}

/** Storage for payments. The Supabase implementation writes with the service role. */
export interface PaymentRepository {
  getJob(jobId: string): Promise<PaymentJob | null>;
  listPaymentsForJob(jobId: string): Promise<PaymentRecord[]>;
  /** Inserts a row with status `pending`. */
  insertPayment(row: NewPaymentRecord): Promise<PaymentRecord>;
  setProviderToken(id: string, providerToken: string): Promise<void>;
  getPaymentByRef(ref: string): Promise<PaymentRecord | null>;
  /** Increments `attempts` atomically and stores the raw lookup response. */
  recordLookup(id: string, raw: unknown): Promise<void>;
  /**
   * Sets the status only if the current status is one of `from` (a conditional update).
   * Returns the updated row, or null if nothing changed.
   */
  transitionStatus(
    id: string,
    from: PaymentStatus[],
    to: PaymentStatus,
    extra?: { verifiedAt?: Date },
  ): Promise<PaymentRecord | null>;
  /** Pending rows created before `cutoff`. */
  listPendingCreatedBefore(cutoff: Date): Promise<PaymentRecord[]>;
}

export type PaymentErrorCode =
  | "job_not_found"
  | "not_job_owner"
  | "invalid_fare"
  | "payment_not_allowed"
  | "already_paid"
  | "payment_not_found";

export class PaymentError extends Error {
  constructor(
    readonly code: PaymentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

function normalizeEmail(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function toCents(amountNad: number): number {
  return Math.round(amountNad * 100);
}

/**
 * Amount to charge, from the server's copy of the job fare.
 * Halves always add up to the total: the first half is rounded to the nearest cent (half up)
 * and the second half is the remainder. N$100.01 → 50.01 + 50.00.
 */
export function computeAmount(fareNad: number, paymentType: PaymentType): number {
  if (!Number.isFinite(fareNad) || fareNad <= 0) {
    throw new PaymentError("invalid_fare", "The job has no valid fare to charge.");
  }
  const totalCents = toCents(fareNad);
  const firstHalfCents = Math.round(totalCents / 2);
  const cents =
    paymentType === "full"
      ? totalCents
      : paymentType === "first_half"
        ? firstHalfCents
        : totalCents - firstHalfCents;
  if (cents <= 0) throw new PaymentError("invalid_fare", "The amount to charge is too small.");
  return cents / 100;
}

function refPart(value: string): string {
  const cleaned = value.trim().replace(/[^A-Za-z0-9-]/g, "-");
  return cleaned || "unknown";
}

/** Reference in the format bookingId_paymentType_bookingType_timestamp (ms since epoch). */
export function buildRef(
  jobId: string,
  paymentType: PaymentType,
  bookingType: string,
  now: Date,
): string {
  return `${refPart(jobId)}_${paymentType}_${refPart(bookingType)}_${now.getTime()}`;
}

function amountsMatch(a: number | undefined, b: number): boolean {
  return a !== undefined && Number.isFinite(a) && toCents(a) === toCents(b);
}

/** True when `callerEmail` is the job's customer or business owner (case-insensitive). */
export function callerOwnsJob(job: PaymentJob, callerEmail: string): boolean {
  const caller = normalizeEmail(callerEmail);
  if (!caller) return false;
  const owners = [job.customerEmail, job.customerId, job.businessEmail, job.businessId].map(
    normalizeEmail,
  );
  return owners.includes(caller);
}

/** Checks the job state and earlier payments allow this payment type. Throws if not. */
function assertPaymentAllowed(
  job: PaymentJob,
  paymentType: PaymentType,
  payments: PaymentRecord[],
): void {
  const settled = payments.filter((p) => p.status === "completed" || p.status === "processing");
  const has = (type: PaymentType) => settled.some((p) => p.paymentType === type);

  if (has(paymentType) || has("full")) {
    throw new PaymentError("already_paid", "This job is already paid.");
  }

  if (paymentType === "full" || paymentType === "first_half") {
    if (paymentType === "full" && has("first_half")) {
      throw new PaymentError("payment_not_allowed", "The first half is paid; pay the second half.");
    }
    if (job.status !== "pending") {
      throw new PaymentError(
        "payment_not_allowed",
        "This payment can only be made before the job is dispatched.",
      );
    }
    return;
  }

  // second_half
  if (job.status !== "completed") {
    throw new PaymentError(
      "payment_not_allowed",
      "The second half can only be paid once the job is completed.",
    );
  }
  const firstHalfCompleted = payments.some(
    (p) => p.paymentType === "first_half" && p.status === "completed",
  );
  if (!firstHalfCompleted) {
    throw new PaymentError("payment_not_allowed", "The first half has not been paid.");
  }
}

const PAYMENT_TYPES: PaymentType[] = ["full", "first_half", "second_half"];

/**
 * Payment types the job can take right now, using the same rules as createPaymentForJob.
 * An invalid fare allows nothing.
 */
export function allowedPaymentTypes(job: PaymentJob, payments: PaymentRecord[]): PaymentType[] {
  return PAYMENT_TYPES.filter((type) => {
    try {
      assertPaymentAllowed(job, type, payments);
      computeAmount(job.estimatedFare, type);
      return true;
    } catch (error) {
      if (error instanceof PaymentError) return false;
      throw error;
    }
  });
}

export interface CreatePaymentForJobInput {
  jobId: string;
  paymentType: PaymentType;
  /** From the verified server session. `email` must be the signed-in user's email. */
  caller: PaymentCustomer;
  /** Fixed URL, or built from the new payment's ref (so the return page knows which one). */
  returnUrl: string | ((ref: string) => string);
  now?: Date;
}

export interface CreatePaymentForJobResult {
  payment: PaymentRecord;
  paymentUrl: string;
}

export type VerifyOutcome =
  | "completed"
  | "already_completed"
  | "pending"
  | "failed"
  | "amount_mismatch"
  | "expired"
  | "closed"
  | "no_provider_token";

export interface VerifyPaymentResult {
  payment: PaymentRecord;
  outcome: VerifyOutcome;
  changed: boolean;
}

export interface ExpireStaleResult {
  expired: string[];
  completed: string[];
  /** Left as they were, with the reason (lookup error, amount mismatch). */
  skipped: { ref: string; reason: string }[];
}

export function createPaymentService(deps: {
  provider: PaymentProvider;
  repository: PaymentRepository;
  now?: () => Date;
}) {
  const { provider, repository } = deps;
  const clock = deps.now ?? (() => new Date());

  async function createPaymentForJob(
    input: CreatePaymentForJobInput,
  ): Promise<CreatePaymentForJobResult> {
    const now = input.now ?? clock();
    const job = await repository.getJob(input.jobId);
    if (!job) throw new PaymentError("job_not_found", "Job not found.");

    const callerEmail = normalizeEmail(input.caller.email);
    if (!callerOwnsJob(job, callerEmail)) {
      throw new PaymentError("not_job_owner", "You can only pay for your own job.");
    }

    const payments = await repository.listPaymentsForJob(job.id);
    assertPaymentAllowed(job, input.paymentType, payments);
    const amountNad = computeAmount(job.estimatedFare, input.paymentType);

    const ref = buildRef(job.id, input.paymentType, job.serviceType ?? "job", now);
    const payment = await repository.insertPayment({
      jobId: job.id,
      customerEmail: callerEmail,
      ref,
      paymentType: input.paymentType,
      amountNad,
      provider: provider.name,
    });

    try {
      const created = await provider.createPayment({
        ref,
        amountNad,
        customer: { ...input.caller, email: callerEmail },
        returnUrl: typeof input.returnUrl === "function" ? input.returnUrl(ref) : input.returnUrl,
      });
      await repository.setProviderToken(payment.id, created.providerToken);
      return {
        payment: { ...payment, providerToken: created.providerToken },
        paymentUrl: created.paymentUrl,
      };
    } catch (error) {
      await repository.transitionStatus(payment.id, ["pending"], "failed");
      throw error;
    }
  }

  async function verifyPayment(ref: string, now = clock()): Promise<VerifyPaymentResult> {
    const payment = await repository.getPaymentByRef(ref);
    if (!payment) throw new PaymentError("payment_not_found", "Payment not found.");

    if (payment.status === "completed") {
      return { payment, outcome: "already_completed", changed: false };
    }
    if (payment.status !== "pending" && payment.status !== "processing") {
      return { payment, outcome: "closed", changed: false };
    }
    if (!payment.providerToken) {
      return { payment, outcome: "no_provider_token", changed: false };
    }

    const lookup = await provider.lookupPayment(payment.providerToken);
    await repository.recordLookup(payment.id, lookup.raw);

    const open: PaymentStatus[] = ["pending", "processing"];
    const settle = async (
      to: PaymentStatus,
      outcome: VerifyOutcome,
      verifiedAt?: Date,
    ): Promise<VerifyPaymentResult> => {
      const updated = await repository.transitionStatus(payment.id, open, to, { verifiedAt });
      if (updated) return { payment: updated, outcome, changed: true };
      // Someone else moved it first; report the current row without changing it.
      const current = (await repository.getPaymentByRef(ref)) ?? payment;
      return {
        payment: current,
        outcome: current.status === "completed" ? "already_completed" : "closed",
        changed: false,
      };
    };

    if (lookup.status === "paid") {
      if (!amountsMatch(lookup.amountNad, payment.amountNad)) {
        return { payment, outcome: "amount_mismatch", changed: false };
      }
      const others = await repository.listPaymentsForJob(payment.jobId);
      const conflicts = others.some(
        (other) =>
          other.id !== payment.id &&
          (other.status === "completed" || other.status === "processing") &&
          (other.paymentType === payment.paymentType ||
            other.paymentType === "full" ||
            payment.paymentType === "full"),
      );
      if (conflicts) throw new PaymentError("already_paid", "This job is already paid.");
      return settle("completed", "completed", now);
    }
    if (lookup.status === "failed") return settle("failed", "failed");
    if (
      payment.status === "pending" &&
      now.getTime() - payment.createdAt.getTime() >= PAYMENT_INTENT_TTL_MS
    ) {
      const expired = await repository.transitionStatus(payment.id, ["pending"], "expired");
      if (expired) return { payment: expired, outcome: "expired", changed: true };
      return {
        payment: (await repository.getPaymentByRef(ref)) ?? payment,
        outcome: "closed",
        changed: false,
      };
    }
    return { payment, outcome: "pending", changed: false };
  }

  /** Re-checks pending payments older than 30 minutes and expires those still unpaid. */
  async function expireStale(now: Date = clock()): Promise<ExpireStaleResult> {
    const cutoff = new Date(now.getTime() - PAYMENT_INTENT_TTL_MS);
    const stale = await repository.listPendingCreatedBefore(cutoff);
    const result: ExpireStaleResult = { expired: [], completed: [], skipped: [] };

    for (const payment of stale) {
      if (payment.providerToken) {
        let outcome: VerifyOutcome;
        try {
          outcome = (await verifyPayment(payment.ref, now)).outcome;
        } catch (error) {
          // Never expire a payment we could not check: the customer may have paid.
          result.skipped.push({ ref: payment.ref, reason: (error as Error).message });
          continue;
        }
        if (outcome === "completed" || outcome === "already_completed") {
          result.completed.push(payment.ref);
          continue;
        }
        if (outcome === "amount_mismatch") {
          result.skipped.push({ ref: payment.ref, reason: "amount_mismatch" });
          continue;
        }
        if (outcome === "expired") result.expired.push(payment.ref);
        if (outcome !== "pending") continue;
      }
      const expired = await repository.transitionStatus(payment.id, ["pending"], "expired");
      if (expired) result.expired.push(payment.ref);
    }
    return result;
  }

  return { createPaymentForJob, verifyPayment, expireStale };
}

export type PaymentService = ReturnType<typeof createPaymentService>;
