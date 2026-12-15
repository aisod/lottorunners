import { getSupabaseClient } from "@/lib/supabase/client";
import type { handleCreatePayment, handleVerifyPayment } from "./payment-handlers";
import type { PaymentType } from "./types";

async function post<T>(operation: "create" | "verify" | "product", body: object): Promise<T> {
  const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
  if (!session) throw new Error("Unauthorized");
  const response = await fetch("/api/payments/" + operation, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    redirect: "error",
  });
  if (response.status === 401) throw new Error("Unauthorized");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Payment service unavailable.");
  return result;
}

export function createPayment(jobId: string, paymentType: PaymentType) {
  return post<Awaited<ReturnType<typeof handleCreatePayment>>>("create", { jobId, paymentType });
}

export function verifyPayment(ref: string) {
  return post<Awaited<ReturnType<typeof handleVerifyPayment>>>("verify", { ref });
}

export function verifyProductPayment(id: string) {
  return post<{ id: string; status: string; amountNad: number }>("product", {
    action: "verify",
    id,
  });
}
