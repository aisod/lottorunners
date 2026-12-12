import { useState, useEffect, useCallback, useMemo } from "react";
import { db } from "./supabase";
import { TRUCKS, type ServiceType } from "./data";
import { BUSINESS_RATES } from "./mock";
const services: ServiceType[] = ["errand", "ride", "truck", "delivery"];
const nonnegative = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
export function usePricing(
  userId: string | undefined,
  setTruckPrices: (prices: Record<string, number>) => void,
) {
  const [attempt, setAttempt] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(!!db);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const [rates, setRates] = useState<Record<ServiceType, number[]>>(() =>
    db ? { ride: [], errand: [], truck: [], delivery: [] } : { ...BUSINESS_RATES, ride: [30, 12] },
  );
  const [eta, setEta] = useState<Record<ServiceType, number>>({
    ride: 5,
    errand: 4,
    truck: 12,
    delivery: 3,
  });
  const [helperFee, setHelperFee] = useState(db ? 0 : 80),
    [platformFeePercent, setFee] = useState(db ? 0 : 33.33);
  useEffect(() => {
    if (!db || !userId) return;
    let active = true;
    const client = db;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const { data, error } = await client
          .from("app_config")
          .select("value")
          .eq("key", "marketplace_pricing")
          .single();
        if (error) throw error;
        const config = typeof data.value === "string" ? JSON.parse(data.value) : data.value;
        if (
          !config ||
          !nonnegative(config.platformFeePercent) ||
          config.platformFeePercent > 100 ||
          !nonnegative(config.truckExtraHelperFee) ||
          !TRUCKS.every((t) => nonnegative(config.truckSizeBase?.[t.id])) ||
          !services.every(
            (k) =>
              nonnegative(config[k]?.baseFare) &&
              nonnegative(config[k]?.perKm) &&
              nonnegative(config[k]?.etaMin),
          )
        )
          throw Error("Incomplete pricing");
        if (!active) return;
        setRates(
          Object.fromEntries(
            services.map((k) => [k, [config[k].baseFare, config[k].perKm]]),
          ) as Record<ServiceType, number[]>,
        );
        setEta(
          Object.fromEntries(services.map((k) => [k, config[k].etaMin])) as Record<
            ServiceType,
            number
          >,
        );
        setTruckPrices(config.truckSizeBase);
        setHelperFee(config.truckExtraHelperFee);
        setFee(config.platformFeePercent);
      } catch {
        if (active) setError("Could not load marketplace pricing.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId, attempt, setTruckPrices]);
  const pricingState = useMemo(() => ({ loading, error, retry }), [loading, error, retry]);
  return { rates, eta, platformFeePercent, helperFee, pricingState };
}
