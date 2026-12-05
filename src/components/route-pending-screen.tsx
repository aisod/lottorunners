import { CustomerBrandMark } from "@/components/customer-header-logo";

/**
 * Shown while a client-only route (`ssr: false`) checks the session in the browser,
 * so protected screens never render before their auth guard has run.
 */
export function RoutePendingScreen() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background"
      role="status"
      aria-live="polite"
    >
      <CustomerBrandMark />
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-muted border-t-primary" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
