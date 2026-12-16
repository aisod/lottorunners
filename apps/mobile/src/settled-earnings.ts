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
  const value = (input: unknown) => {
    const number = Number(input);
    if (input == null || !Number.isFinite(number) || number < 0)
      throw new Error("Settled earnings unavailable.");
    return number;
  };
  const total = value(summary.total_nad);
  const jobs = value(summary.settled_jobs);
  return {
    summary: {
      today: value(summary.today_nad),
      week: value(summary.week_nad),
      month: value(summary.month_nad),
      total,
      average: jobs ? total / jobs : 0,
    },
    payments: paymentsResult.data.map((raw: Record<string, unknown>) => {
      if (typeof raw.job_id !== "string" || typeof raw.verified_at !== "string")
        throw new Error("Settled earnings unavailable.");
      return {
        jobId: raw.job_id,
        gross: value(raw.gross_nad),
        net: value(raw.runner_nad),
        verifiedAt: raw.verified_at,
      };
    }),
  };
}
