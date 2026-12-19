const messages: Record<string, string> = {
  job_not_pending: "This job is no longer available.",
  runner_has_active_job: "You already have an active job.",
  job_not_yet_available: "This job is not available yet.",
  job_taken: "Another runner took this job.",
  invalid_transition: "This job has changed. Refresh and try again.",
  not_allowed: "You are not allowed to do this.",
  fare_changed: "The fare has changed. Review it and try again.",
  distance_out_of_range: "The route distance could not be verified. Check the route and try again.",
  balance_changed: "Your balance has changed. Review it and try again.",
  same_pickup_destination: "Choose different pickup and destination locations.",
};

export function toUserMessage(error: unknown): string {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code.toLowerCase() : "";
  const message = typeof record.message === "string" ? record.message.toLowerCase() : "";
  for (const [key, value] of Object.entries(messages)) {
    if (code === key || message.includes(key)) return value;
  }
  if (
    code === "42501" ||
    message.includes("row-level security") ||
    message.includes("row level security")
  )
    return "You are not allowed to do this.";
  if (message.includes("jwt") && message.includes("expir"))
    return "Your session ended. Sign in again.";
  if (message.includes("timeout") || message.includes("timed out"))
    return "The request timed out. Try again.";
  if (message.includes("network") || message.includes("failed to fetch"))
    return "Check your connection and try again.";
  if (message.includes("invalid login credentials")) return "Email or password is incorrect.";
  if (message.includes("email not confirmed")) return "Confirm your email before signing in.";
  if (code === "429" || message.includes("rate limit"))
    return "Too many attempts. Try again later.";
  return "Something went wrong. Try again.";
}

export function acceptErrorMessage(error: unknown, scheduledAt?: number): string {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const text = `${record.code ?? ""} ${record.message ?? ""}`.toLowerCase();
  if (text.includes("job_not_yet_available")) return scheduledAt ? `Not available yet: scheduled for ${new Date(scheduledAt).toLocaleString()}.` : "This job is not available yet.";
  if (text.includes("job_taken") || text.includes("job_not_pending")) return "Another runner took this job.";
  return toUserMessage(error);
}
