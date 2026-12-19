export type BookingRpc = (name: string, payload: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;

export class FareChanged extends Error {
  constructor(public fare: number) { super("fare_changed"); }
}

export async function submitBooking(rpc: BookingRpc, payload: Record<string, unknown>, confirmedFare?: number) {
  async function quote() {
    const result = await rpc("quote_marketplace_job", payload);
    if (result.error) throw result.error;
    const fare = (result.data as { estimatedFare?: number } | null)?.estimatedFare;
    if (typeof fare !== "number" || !Number.isFinite(fare)) throw new Error("Invalid quote");
    return fare;
  }
  const fare = await quote();
  if (Math.abs(fare - (confirmedFare ?? Number(payload.estimatedFare))) > 1) throw new FareChanged(fare);
  const result = await rpc("create_marketplace_job", { ...payload, estimatedFare: fare });
  if (result.error) {
    const error = result.error as { message?: string; code?: string };
    if ((error.message ?? "").includes("fare_changed") || error.code === "fare_changed") throw new FareChanged(await quote());
    throw result.error;
  }
  if (!result.data) throw new Error("Missing created job");
  return result.data;
}
