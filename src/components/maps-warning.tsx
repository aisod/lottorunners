export type MapsStatus = "loading" | "configured" | "missing" | "unknown";

export function MapsWarning({ status }: { status: MapsStatus }) {
  if (status === "configured" || status === "loading") return null;
  return (
    <p
      role="alert"
      className="rounded-xl border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900"
    >
      {status === "missing"
        ? "GOOGLE_MAPS_SERVER_KEY is not configured. Address search and route lookup are unavailable."
        : "Could not check the server maps configuration."}
    </p>
  );
}
