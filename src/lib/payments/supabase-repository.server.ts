import type { SupabaseClient } from "@supabase/supabase-js";
import type { OwnedJobRow, PaymentsStore } from "./payment-handlers";
import type { NewPaymentRecord, PaymentJob, PaymentRecord } from "./payment-service";
import type { PaymentStatus, PaymentType } from "./types";

/**
 * SERVER ONLY. Payment storage over Supabase. Writes to `public.payments` need the service-role
 * client (`supabaseAdmin`): the table has no insert/update grants for signed-in users.
 * `public.payments` is not in the generated Database types yet, so the client is untyped here.
 */

const PAYMENT_COLUMNS =
  "id, job_id, customer_email, ref, payment_type, amount_nad, status, provider, provider_token, attempts, verified_at, created_at";

export interface PaymentRow {
  id: string;
  job_id: string;
  customer_email: string;
  ref: string;
  payment_type: string;
  amount_nad: number | string;
  status: string;
  provider: string;
  provider_token: string | null;
  attempts: number | null;
  verified_at: string | null;
  created_at: string;
}

export function mapPaymentRow(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    jobId: row.job_id,
    customerEmail: row.customer_email,
    ref: row.ref,
    paymentType: row.payment_type as PaymentType,
    // Postgres numeric may arrive as a string.
    amountNad: Number(row.amount_nad),
    status: row.status as PaymentStatus,
    provider: row.provider,
    providerToken: row.provider_token,
    attempts: row.attempts ?? 0,
    verifiedAt: row.verified_at ? new Date(row.verified_at) : null,
    createdAt: new Date(row.created_at),
  };
}

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** Maps a `marketplace_jobs` row (job stored as JSON in `payload`) to the payment job shape. */
export function mapJobRow(row: { id: string; payload: unknown }): PaymentJob | null {
  if (!row.payload || typeof row.payload !== "object" || Array.isArray(row.payload)) return null;
  const payload = row.payload as Record<string, unknown>;
  const fare = Number(payload.estimatedFare);
  return {
    id: row.id,
    status: readString(payload, "status") ?? "unknown",
    estimatedFare: Number.isFinite(fare) ? fare : 0,
    customerEmail: readString(payload, "customerEmail"),
    customerId: readString(payload, "customerId"),
    businessEmail: readString(payload, "businessEmail"),
    businessId: readString(payload, "businessId"),
    serviceType: readString(payload, "serviceType"),
  };
}

/** Job plus a one-line description (route or description) for lists. */
export function mapOwnedJobRow(row: { id: string; payload: unknown }): OwnedJobRow | null {
  const job = mapJobRow(row);
  if (!job) return null;
  const payload = row.payload as Record<string, unknown>;
  const pickup = readString(payload, "pickupAddress");
  const dropoff = readString(payload, "dropoffAddress");
  const route = pickup && dropoff ? `${pickup} → ${dropoff}` : (pickup ?? dropoff);
  const createdAt = Number(payload.createdAt);
  return {
    job,
    summary: route ?? readString(payload, "description") ?? job.serviceType ?? "Job",
    createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : null,
  };
}

function fail(operation: string, error: { message: string }): never {
  throw new Error(`payments ${operation} failed: ${error.message}`);
}

export function createSupabasePaymentsStore(client: SupabaseClient): PaymentsStore {
  const payments = () => client.from("payments");

  return {
    async getJob(jobId) {
      const { data, error } = await client
        .from("marketplace_jobs")
        .select("id, payload")
        .eq("id", jobId)
        .maybeSingle();
      if (error) fail("getJob", error);
      return data ? mapJobRow(data as { id: string; payload: unknown }) : null;
    },

    async listPaymentsForJob(jobId) {
      const { data, error } = await payments()
        .select(PAYMENT_COLUMNS)
        .eq("job_id", jobId)
        .order("created_at", { ascending: false });
      if (error) fail("listPaymentsForJob", error);
      return ((data ?? []) as PaymentRow[]).map(mapPaymentRow);
    },

    async listPaymentsForCustomer(email) {
      const { data, error } = await payments()
        .select(PAYMENT_COLUMNS)
        .eq("customer_email", email.trim().toLowerCase())
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) fail("listPaymentsForCustomer", error);
      return ((data ?? []) as PaymentRow[]).map(mapPaymentRow);
    },

    async insertPayment(row: NewPaymentRecord) {
      const { data, error } = await payments()
        .insert({
          job_id: row.jobId,
          customer_email: row.customerEmail,
          ref: row.ref,
          payment_type: row.paymentType,
          amount_nad: row.amountNad,
          provider: row.provider,
          status: "pending",
        })
        .select(PAYMENT_COLUMNS)
        .single();
      if (error) fail("insertPayment", error);
      return mapPaymentRow(data as PaymentRow);
    },

    async setProviderToken(id, providerToken) {
      const { error } = await payments().update({ provider_token: providerToken }).eq("id", id);
      if (error) fail("setProviderToken", error);
    },

    async getPaymentByRef(ref) {
      const { data, error } = await payments().select(PAYMENT_COLUMNS).eq("ref", ref).maybeSingle();
      if (error) fail("getPaymentByRef", error);
      return data ? mapPaymentRow(data as PaymentRow) : null;
    },

    /**
     * Read-then-conditional-update (compare-and-set on `attempts`), retried a few times.
     * Not a single atomic increment: under heavy contention a count may be lost, which only
     * affects the attempts counter, never the payment status.
     */
    async recordLookup(id, raw) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data: current, error: readError } = await payments()
          .select("attempts")
          .eq("id", id)
          .single();
        if (readError) fail("recordLookup", readError);
        const attempts = Number((current as { attempts: number | null }).attempts ?? 0);
        const { data, error } = await payments()
          .update({ attempts: attempts + 1, raw_lookup: raw ?? null })
          .eq("id", id)
          .eq("attempts", attempts)
          .select("id");
        if (error) fail("recordLookup", error);
        if (Array.isArray(data) && data.length > 0) return;
      }
      console.warn("[payments] recordLookup lost an attempts increment after retries", { id });
    },

    async transitionStatus(id, from, to, extra) {
      const patch: Record<string, unknown> = { status: to };
      if (extra?.verifiedAt) patch.verified_at = extra.verifiedAt.toISOString();
      const { data, error } = await payments()
        .update(patch)
        .eq("id", id)
        .in("status", from)
        .select(PAYMENT_COLUMNS);
      if (error) fail("transitionStatus", error);
      const rows = (data ?? []) as PaymentRow[];
      return rows.length > 0 ? mapPaymentRow(rows[0]) : null;
    },

    async listPendingCreatedBefore(cutoff) {
      const { data, error } = await payments()
        .select(PAYMENT_COLUMNS)
        .eq("status", "pending")
        .lt("created_at", cutoff.toISOString())
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) fail("listPendingCreatedBefore", error);
      return ((data ?? []) as PaymentRow[]).map(mapPaymentRow);
    },
  };
}

/** Jobs visible to the signed-in user (RLS feed, user-scoped client), mapped for payments. */
export async function fetchVisibleJobs(userClient: SupabaseClient): Promise<OwnedJobRow[]> {
  const { data, error } = await userClient.rpc("fetch_marketplace_jobs_feed");
  if (error) fail("fetchVisibleJobs", error);
  if (!Array.isArray(data)) return [];
  return (data as { id: string; payload: unknown }[])
    .map(mapOwnedJobRow)
    .filter((row): row is OwnedJobRow => row !== null);
}

/** Profile fields used to build the payment caller (name, phone, admin role). */
export async function fetchCallerProfile(
  client: SupabaseClient,
  userId: string,
): Promise<{ display_name: string | null; phone: string | null; roles: string[] | null } | null> {
  const { data, error } = await client
    .from("profiles")
    .select("display_name, phone, roles")
    .eq("id", userId)
    .maybeSingle();
  if (error) fail("fetchCallerProfile", error);
  return (
    (data as { display_name: string | null; phone: string | null; roles: string[] | null }) ?? null
  );
}
