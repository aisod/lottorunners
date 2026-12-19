type RpcResult = { data: unknown; error: unknown };
type RpcClient = { rpc(name: string): PromiseLike<RpcResult> };

export async function loadSettledRunnerEarnings(client: RpcClient) {
  const [summaryResult, paymentsResult] = await Promise.all([
    client.rpc("my_settled_runner_summary"),
    client.rpc("my_settled_runner_payments"),
  ]);
  if (
    summaryResult.error ||
    paymentsResult.error ||
    !Array.isArray(summaryResult.data) ||
    !summaryResult.data[0] ||
    !Array.isArray(paymentsResult.data)
  ) {
    throw new Error("Settled earnings unavailable.");
  }
  const summary = summaryResult.data[0] as Record<string, unknown>;
  const value = (input: unknown, signed = false) => {
    const number = Number(input);
    if (input == null || !Number.isFinite(number) || (!signed && number < 0))
      throw new Error("Settled earnings unavailable.");
    return number;
  };
  const total = value(summary.total_nad, true);
  const jobs = value(summary.settled_jobs);
  return {
    summary: {
      today: value(summary.today_nad, true),
      week: value(summary.week_nad, true),
      month: value(summary.month_nad, true),
      total,
      average: jobs ? total / jobs : 0,
    },
    payments: paymentsResult.data.map((raw: Record<string, unknown>) => {
      if (typeof raw.job_id !== "string" || typeof raw.verified_at !== "string")
        throw new Error("Settled earnings unavailable.");
      return {
        jobId: raw.job_id,
        gross: value(raw.gross_nad, true),
        net: value(raw.runner_nad, true),
        verifiedAt: raw.verified_at,
      };
    }),
  };
}

export function formatSettledEarnings(amount: number) {
  return amount < 0 ? `N$ \u2212${Math.abs(amount).toFixed(2)} owed` : `N$ ${amount.toFixed(2)}`;
}
