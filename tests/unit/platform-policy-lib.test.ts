import { describe, expect, it } from "vitest";
import {
  classifyPolicyError,
  commissionPercent,
  diffPolicy,
  groupRegistry,
  registryDefaults,
  validatePolicy,
  type PolicyRegistryEntry,
} from "@/lib/platform-policy";

const entry = (
  key: string,
  group_name: string,
  value_type: PolicyRegistryEntry["value_type"],
  default_value: PolicyRegistryEntry["default_value"],
  minimum: number | null = null,
  maximum: number | null = null,
): PolicyRegistryEntry => ({
  key,
  group_name,
  label: key,
  value_type,
  default_value,
  minimum,
  maximum,
  unit: null,
  snapshot_at: "quote",
});

const registry = [
  entry("workerBatchSize", "workers", "integer", 100, 1, 1000),
  entry("commissionBps", "money", "integer", 3333, 0, 10000),
  entry("fullPaymentEnabled", "money", "boolean", true),
  entry("splitPaymentEnabled", "money", "boolean", true),
  entry("operationalRetentionDays", "retention", "integer", 30, 0, 365),
  entry("financialRetentionDays", "retention", "integer", 365, 30, 3650),
  entry("issuerName", "billing", "text", "Lotto", 1, 10),
];

describe("platform policy helpers", () => {
  it("orders groups the way the settings screen shows them", () => {
    expect(groupRegistry(registry).map((g) => g.group)).toEqual([
      "money",
      "retention",
      "workers",
      "billing",
    ]);
  });

  it("reads defaults from the registry", () => {
    expect(registryDefaults(registry).commissionBps).toBe(3333);
  });

  it("lists only the changed settings", () => {
    const defaults = registryDefaults(registry);
    expect(diffPolicy(registry, defaults, { ...defaults, commissionBps: 2800 })).toEqual([
      { key: "commissionBps", label: "commissionBps", from: 3333, to: 2800 },
    ]);
  });

  it("accepts the defaults and flags each kind of bad value", () => {
    const defaults = registryDefaults(registry);
    expect(validatePolicy(registry, defaults)).toEqual({});
    expect(validatePolicy(registry, { ...defaults, commissionBps: 10001 }).commissionBps).toBe(
      "Enter 0 to 10000.",
    );
    expect(validatePolicy(registry, { ...defaults, commissionBps: 12.5 }).commissionBps).toBe(
      "Enter a whole number.",
    );
    expect(validatePolicy(registry, { ...defaults, commissionBps: Number.NaN }).commissionBps).toBe(
      "Enter a whole number.",
    );
    expect(validatePolicy(registry, { ...defaults, issuerName: "   " }).issuerName).toBeDefined();
    expect(
      validatePolicy(registry, { ...defaults, issuerName: "x".repeat(11) }).issuerName,
    ).toBeDefined();
  });

  it("applies the cross-field rules the database enforces", () => {
    const defaults = registryDefaults(registry);
    expect(
      validatePolicy(registry, {
        ...defaults,
        fullPaymentEnabled: false,
        splitPaymentEnabled: false,
      }).fullPaymentEnabled,
    ).toMatch(/at least one/);
    expect(
      validatePolicy(registry, { ...defaults, fullPaymentEnabled: false }).fullPaymentEnabled,
    ).toMatch(/Split-only/);
    expect(
      validatePolicy(registry, {
        ...defaults,
        operationalRetentionDays: 60,
        financialRetentionDays: 40,
      }).financialRetentionDays,
    ).toMatch(/cover operational/);
  });

  it("turns basis points into a percentage without rounding away decimals", () => {
    expect(commissionPercent(3333)).toBe(33.33);
    expect(commissionPercent(2513)).toBe(25.13);
  });

  it("classifies server errors", () => {
    expect(classifyPolicyError({ code: "42501" }).kind).toBe("denied");
    expect(classifyPolicyError({ code: "40001" }).kind).toBe("conflict");
    expect(classifyPolicyError({ code: "22023", message: "Invalid policy setting: x" })).toEqual({
      kind: "invalid",
      message: "Invalid policy setting: x",
    });
    expect(classifyPolicyError(null).kind).toBe("unavailable");
  });
});
