import { hydratePlatformPricing } from "@/lib/platform-pricing";
import { Button } from "@/components/ui/button";

export function PricingAvailabilityMessage({ state }: { state: "loading" | "ready" | "error" }) {
  if (state === "ready") return null;
  return (
    <div role="status" className="rounded-xl border border-border bg-card p-3 text-sm">
      {state === "loading" ? "Loading marketplace pricing…" : "Could not load marketplace pricing."}
      {state === "error" && (
        <Button
          type="button"
          variant="outline"
          className="ml-3"
          onClick={() => void hydratePlatformPricing()}
        >
          Retry
        </Button>
      )}
    </div>
  );
}
