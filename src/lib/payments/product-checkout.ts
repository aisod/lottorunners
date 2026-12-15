import type { PaymentProvider } from "./types";

export type ProductPayment = {
  id: string;
  amount_nad: number;
  status: string;
  provider: string | null;
  provider_token: string | null;
  verified_at: string | null;
};

export async function verifyProductCheckout(
  order: ProductPayment,
  provider: PaymentProvider,
  settle: (id: string, provider: string, token: string, amount: number | null) => Promise<string>,
) {
  if (order.verified_at || !order.provider_token) return order.status;
  if (order.provider !== provider.name) throw Error("Checkout provider changed.");
  const result = await provider.lookupPayment(order.provider_token);
  if (result.status !== "paid") return result.status;
  const amount =
    typeof result.amountNad === "number" && Number.isFinite(result.amountNad)
      ? result.amountNad
      : null;
  return settle(order.id, provider.name, order.provider_token, amount);
}
