import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiError } from "@/lib/api-user.server";
import { buildPaymentCaller, buildReturnUrl } from "./payment-handlers";
import { verifyProductCheckout, type ProductPayment } from "./product-checkout";
import { getPaymentProvider } from "./provider.server";
import { fetchCallerProfile } from "./supabase-repository.server";

const schema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("start"),
      request: z.string().uuid(),
      kind: z.enum(["bus", "contract", "package"]),
      item: z.string().min(1).max(100),
      quantity: z.number().int().min(1).max(500).default(1),
      weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
      time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)
        .optional(),
      renewedFrom: z.string().uuid().optional(),
    })
    .strict(),
  z.object({ action: z.literal("resume"), id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("verify"), id: z.string().uuid() }).strict(),
]);

type Order = ProductPayment & {
  user_id: string;
  kind: "bus" | "contract" | "package";
  hold_until: string | null;
  payment_url: string | null;
};

export async function handleProductPayment(
  caller: { id: string; email: string },
  origin: string,
  body: unknown,
) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) return apiError(400, "Invalid order.");
  const input = parsed.data;
  const client = supabaseAdmin as unknown as SupabaseClient;
  try {
    const result =
      input.action === "start"
        ? await client.rpc("start_product_order", {
            p_user: caller.id,
            p_request: input.request,
            p_kind: input.kind,
            p_item: input.item,
            p_quantity: input.quantity,
            p_weekdays: input.weekdays,
            p_time: input.time,
            p_renewed_from: input.renewedFrom,
          })
        : await client
            .from("product_orders")
            .select("*")
            .eq("id", input.id)
            .eq("user_id", caller.id)
            .maybeSingle();
    const order = result.data as Order | null;
    if (result.error || !order)
      return apiError(
        409,
        "This order is unavailable. Check current options and your recent orders.",
      );
    const provider = getPaymentProvider();
    const headers = { "Cache-Control": "no-store" };
    if (input.action === "verify") {
      const status = await verifyProductCheckout(
        order,
        provider,
        async (id, name, token, amount) => {
          const settled = await client.rpc("settle_product_order", {
            p_id: id,
            p_provider: name,
            p_token: token,
            p_amount: amount,
          });
          if (settled.error || typeof settled.data !== "string")
            throw Error("Settlement unavailable.");
          return settled.data;
        },
      );
      if (status === "failed" && order.status === "pending") {
        await client
          .from("product_orders")
          .update({ status: "failed" })
          .eq("id", order.id)
          .eq("status", "pending")
          .is("verified_at", null);
      }
      return Response.json({ id: order.id, status, amountNad: order.amount_nad }, { headers });
    }
    if (
      order.status !== "pending" ||
      (order.hold_until && Date.parse(order.hold_until) <= Date.now())
    ) {
      return apiError(409, "This checkout is closed. Check its payment before starting another.");
    }
    if (order.payment_url)
      return Response.json({ id: order.id, paymentUrl: order.payment_url }, { headers });
    // Only one caller starts provider checkout for this order. An ambiguous provider error
    // leaves the claim available for operations reconciliation rather than charging twice.
    const claim = await client
      .from("product_orders")
      .update({ provider: provider.name })
      .eq("id", order.id)
      .is("provider", null)
      .select("id")
      .maybeSingle();
    if (!claim.data) return apiError(409, "Checkout is being prepared. Check your order shortly.");
    const profile = await fetchCallerProfile(client, caller.id);
    const customer = buildPaymentCaller(caller.email, profile);
    const returnUrl = new URL(buildReturnUrl(origin, order.id));
    returnUrl.searchParams.set("product", "1");
    const checkout = await provider.createPayment({
      ref: order.id,
      amountNad: order.amount_nad,
      customer,
      returnUrl: returnUrl.toString(),
    });
    const saved = await client
      .from("product_orders")
      .update({
        provider_token: checkout.providerToken,
        payment_url: checkout.paymentUrl,
      })
      .eq("id", order.id);
    if (saved.error) throw Error("Checkout persistence failed.");
    return Response.json({ id: order.id, paymentUrl: checkout.paymentUrl }, { headers });
  } catch {
    return apiError(503, "Checkout is unavailable. Check your order before trying again.");
  }
}
