import type { ServiceConfig, ServiceType, TruckSizeId } from "./types";
import { fetchAppConfigValue, upsertAppConfigValue } from "./supabase/app-config-remote";
import { isSupabaseConfigured } from "./supabase/config";
import { fetchCommissionBps } from "./supabase/platform-policy-remote";
import { commissionPercent } from "./platform-policy";

const CONFIG_KEY = "marketplace_pricing";
const LOCAL_CACHE_KEY = "lr-marketplace-pricing-v1";

export type ServicePricingFields = {
  baseFare: number;
  perKm: number;
  etaMin: number;
};

export type PlatformPricingConfig = {
  errand: ServicePricingFields;
  ride: ServicePricingFields;
  delivery: ServicePricingFields;
  truck: ServicePricingFields;
  truckSizeBase: Record<TruckSizeId, number>;
  truckLabourFee: number;
  truckExtraHelperFee: number;
  platformFeePercent: number;
};

const DEFAULT_LABELS: Record<ServiceType, Omit<ServiceConfig, "id">> = {
  errand: {
    label: "Errand Runner",
    tagline: "A runner on foot or bike does it for you",
    icon: "🏃",
    baseFare: 25,
    perKm: 8,
    etaMin: 4,
    color: "accent",
  },
  ride: {
    label: "Ride",
    tagline: "Point-to-point rides",
    icon: "🚗",
    baseFare: 30,
    perKm: 12,
    etaMin: 5,
    color: "primary",
  },
  delivery: {
    label: "Delivery",
    tagline: "Send a package, fast",
    icon: "🛵",
    baseFare: 20,
    perKm: 10,
    etaMin: 3,
    color: "chart-2",
  },
  truck: {
    label: "Truck",
    tagline: "Furniture, bulk goods, moving",
    icon: "🚛",
    baseFare: 120,
    perKm: 22,
    etaMin: 12,
    color: "chart-3",
  },
};

function buildDefaultConfig(): PlatformPricingConfig {
  return {
    errand: { baseFare: 25, perKm: 8, etaMin: 4 },
    ride: { baseFare: 30, perKm: 12, etaMin: 5 },
    delivery: { baseFare: 20, perKm: 10, etaMin: 3 },
    truck: { baseFare: 120, perKm: 22, etaMin: 12 },
    truckSizeBase: { small: 250, medium: 850, large: 1950 },
    truckLabourFee: 150,
    truckExtraHelperFee: 80,
    platformFeePercent: 33.33,
  };
}

let activeConfig: PlatformPricingConfig = buildDefaultConfig();
let pricingLoadState: "loading" | "ready" | "error" = "loading";
let pricingRequest = 0;

export function getPricingLoadState() {
  return pricingLoadState;
}

function setPricingLoadState(state: typeof pricingLoadState) {
  pricingLoadState = state;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("lr-pricing-updated"));
}

let activeServices: Record<ServiceType, ServiceConfig> = configToServices(activeConfig);

function configToServices(config: PlatformPricingConfig): Record<ServiceType, ServiceConfig> {
  const types: ServiceType[] = ["errand", "ride", "delivery", "truck"];
  const out = {} as Record<ServiceType, ServiceConfig>;
  for (const type of types) {
    const meta = DEFAULT_LABELS[type];
    const p = config[type];
    out[type] = {
      id: type,
      label: meta.label,
      tagline: meta.tagline,
      icon: meta.icon,
      color: meta.color,
      baseFare: p.baseFare,
      perKm: p.perKm,
      etaMin: p.etaMin,
    };
  }
  return out;
}

function applyConfig(config: PlatformPricingConfig): void {
  activeConfig = config;
  activeServices = configToServices(config);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
    window.dispatchEvent(new Event("lr-pricing-updated"));
  }
}

export function getPlatformPricing(): PlatformPricingConfig {
  return activeConfig;
}

/** Live service fares used across customer, business, and runner flows. */
export function getServices(): Record<ServiceType, ServiceConfig> {
  return activeServices;
}

export function getTruckSizeBaseNad(): Record<TruckSizeId, number> {
  return { ...activeConfig.truckSizeBase };
}

export function getTruckLabourFeeNad(): number {
  return activeConfig.truckLabourFee;
}

export function getTruckExtraHelperFeeNad(): number {
  return activeConfig.truckExtraHelperFee;
}

/** The company commission comes from the published business rules, never from price settings. */
export function getPlatformFeePercent(): number {
  return activeConfig.platformFeePercent;
}

function withoutCommission(parsed: Partial<PlatformPricingConfig>): Partial<PlatformPricingConfig> {
  const { platformFeePercent: _ignored, ...rest } = parsed;
  return rest;
}

function completeFareConfig(parsed: Partial<PlatformPricingConfig>): boolean {
  const valid = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0;
  return (
    (["errand", "ride", "delivery", "truck"] as const).every((key) => {
      const fare = parsed[key];
      return fare && valid(fare.baseFare) && valid(fare.perKm) && valid(fare.etaMin);
    }) &&
    (["small", "medium", "large"] as const).every((key) => valid(parsed.truckSizeBase?.[key])) &&
    valid(parsed.truckLabourFee) &&
    valid(parsed.truckExtraHelperFee)
  );
}

async function hydrateCommissionFromPolicy(): Promise<void> {
  const bps = await fetchCommissionBps();
  if (bps !== null) applyConfig({ ...activeConfig, platformFeePercent: commissionPercent(bps) });
}

export async function hydratePlatformPricing(): Promise<void> {
  const request = ++pricingRequest;
  setPricingLoadState("loading");
  if (typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem(LOCAL_CACHE_KEY);
      if (cached) {
        const parsed = withoutCommission(JSON.parse(cached) as Partial<PlatformPricingConfig>);
        const defaults = buildDefaultConfig();
        applyConfig({
          ...defaults,
          ...parsed,
          platformFeePercent: activeConfig.platformFeePercent,
          truckSizeBase: { ...defaults.truckSizeBase, ...parsed.truckSizeBase },
        });
      }
    } catch {
      // ignore
    }
  }

  if (!isSupabaseConfigured()) {
    if (request === pricingRequest) setPricingLoadState("error");
    return;
  }

  try {
    const raw = await fetchAppConfigValue(CONFIG_KEY);
    if (request !== pricingRequest) return;
    if (raw) {
      const parsed = withoutCommission(JSON.parse(raw) as Partial<PlatformPricingConfig>);
      const defaults = buildDefaultConfig();
      applyConfig({
        ...defaults,
        ...parsed,
        platformFeePercent: activeConfig.platformFeePercent,
        truckSizeBase: { ...defaults.truckSizeBase, ...parsed.truckSizeBase },
      });
      setPricingLoadState(completeFareConfig(parsed) ? "ready" : "error");
    } else {
      setPricingLoadState("error");
    }
  } catch {
    if (request === pricingRequest) setPricingLoadState("error");
  }

  try {
    await hydrateCommissionFromPolicy();
  } catch {
    // Commission is refreshed separately from the fare availability state.
  }
}

/** Saves prices. Any commission on `config` is ignored: the server keeps the published value. */
export async function savePlatformPricing(
  config: PlatformPricingConfig,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    applyConfig({ ...config, platformFeePercent: activeConfig.platformFeePercent });
    return { ok: true };
  }

  const bps = await fetchCommissionBps();
  if (bps === null) {
    return { ok: false, error: "Could not confirm the commission from Business rules. Try again." };
  }
  const toSave = { ...config, platformFeePercent: commissionPercent(bps) };

  const result = await upsertAppConfigValue(CONFIG_KEY, JSON.stringify(toSave));
  if (!result.ok) return result;

  applyConfig(toSave);
  return { ok: true };
}

export function subscribePlatformPricing(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => listener();
  window.addEventListener("lr-pricing-updated", handler);
  return () => window.removeEventListener("lr-pricing-updated", handler);
}
