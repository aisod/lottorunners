import { useSyncExternalStore } from "react";
import { getPricingLoadState, subscribePlatformPricing } from "@/lib/platform-pricing";

export function usePricingAvailability() {
  return useSyncExternalStore(
    subscribePlatformPricing,
    getPricingLoadState,
    () => "loading" as const,
  );
}
