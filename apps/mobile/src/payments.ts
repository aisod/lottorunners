export type PaymentType = "full" | "first_half" | "second_half";
export type Checkout = { url: string; ref: string };
type History = { jobId?: string; paymentType?: PaymentType; status?: string };

export function optionsFor(
  job: { id: string; status: string; fareNad: number },
  history: History[],
): PaymentType[] {
  const rows = history.filter((row) => row.jobId === job.id);
  const paid = rows.filter((row) => row.status === "completed");
  if (
    !(job.fareNad > 0) ||
    rows.some((row) => row.status === "processing") ||
    paid.some((row) => row.paymentType === "full" || row.paymentType === "second_half")
  )
    return [];
  if (paid.some((row) => row.paymentType === "first_half"))
    return job.status === "completed" ? ["second_half"] : [];
  return job.status === "pending" ? ["full", "first_half"] : [];
}

// The embedded browser never receives the Supabase session. Intercept only our return URL.
export function isCheckoutReturn(url: string, checkout: Checkout) {
  try {
    const target = new URL(url);
    return (
      target.origin === new URL(checkout.url).origin &&
      target.pathname === "/payments/return" &&
      target.searchParams.get("ref") === checkout.ref
    );
  } catch {
    return false;
  }
}

const messages = {
  completed: "Payment confirmed.",
  pending:
    "Payment is pending. Check again before retrying. Unpaid checkouts expire after 30 minutes.",
  processing: "Your payment is processing. Check again later.",
  failed: "Payment failed. You can try again.",
  expired: "This checkout expired. Start a new payment.",
  refunded: "This payment was refunded.",
};

export function paymentClient(origin: string, access: string, send = fetch) {
  async function post(operation: string, data: object) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await send(origin + "/api/payments/" + operation, {
        method: "POST",
        headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: controller.signal,
        redirect: "error",
      });
      if (!response.ok) throw new Error("Checkout unavailable");
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  return {
    async create(jobId: string, paymentType: PaymentType): Promise<Checkout> {
      const { ref, paymentUrl } = await post("create", { jobId, paymentType });
      const target = new URL(paymentUrl, origin);
      if (
        typeof ref !== "string" ||
        !ref ||
        target.origin !== origin ||
        target.pathname !== "/payments/mock-checkout" ||
        !target.searchParams.get("token")
      )
        throw new Error("Invalid checkout");
      return { ref, url: target.href };
    },
    async verify(ref: string): Promise<string> {
      const result = await post("verify", { ref });
      if (result.ref !== ref || !Object.prototype.hasOwnProperty.call(messages, result.status))
        throw new Error("Unconfirmed payment");
      return messages[result.status as keyof typeof messages];
    },
  };
}
