export type SchedulerStatus =
  | "loading"
  | "healthy"
  | "missing"
  | "waiting"
  | "stale"
  | "failed"
  | "unknown";

export function SchedulerWarning({ status }: { status: SchedulerStatus }) {
  if (status === "healthy" || status === "loading") return null;
  const message = {
    missing: "Scheduled product maintenance is not configured.",
    waiting: "Scheduled product maintenance has not reported a successful run yet.",
    stale: "Scheduled product maintenance has not run recently.",
    failed: "The most recent scheduled product maintenance run failed.",
    unknown: "Could not check scheduled product maintenance.",
  }[status];
  return (
    <p
      role="alert"
      className="rounded-xl border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900"
    >
      {message} Check the scheduler before relying on recurring services.
    </p>
  );
}
