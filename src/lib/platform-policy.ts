// Pure helpers for the versioned business rules. Server RPCs are the authority; this
// module only shapes, validates (for friendlier errors) and compares values.

export type PolicyValue = string | number | boolean;
export type PolicyValues = Record<string, PolicyValue>;

export type PolicyRegistryEntry = {
  key: string;
  group_name: string;
  label: string;
  value_type: "integer" | "boolean" | "text";
  default_value: PolicyValue;
  minimum: number | null;
  maximum: number | null;
  unit: string | null;
  snapshot_at: string;
};

export type PolicyVersion = {
  id: string;
  version: number;
  schemaVersion: number;
  values: PolicyValues;
  effectiveAt: string;
};

export type PolicyEditorState = {
  current: PolicyVersion & { editorId: string | null };
  draft: { baseVersion: number; values: PolicyValues; savedAt: string } | null;
  registry: PolicyRegistryEntry[];
  versions: { version: number; effective_at: string; reason: string }[];
};

export type PolicyChange = { key: string; label: string; from: PolicyValue; to: PolicyValue };

export const POLICY_GROUP_LABELS: Record<string, string> = {
  money: "Money",
  booking: "Bookings",
  bus: "Bus",
  contract: "Contracts",
  packageDefaults: "Packages",
  chat: "Messages",
  retention: "Retention",
  workers: "Operations",
  notifications: "Notifications",
  tracking: "Tracking",
  billing: "Billing documents",
};

const GROUP_ORDER = Object.keys(POLICY_GROUP_LABELS);

export function groupRegistry(registry: PolicyRegistryEntry[]) {
  const groups = new Map<string, PolicyRegistryEntry[]>();
  for (const entry of registry) {
    const list = groups.get(entry.group_name) ?? [];
    list.push(entry);
    groups.set(entry.group_name, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => orderOf(a) - orderOf(b))
    .map(([group, entries]) => ({
      group,
      label: POLICY_GROUP_LABELS[group] ?? group,
      entries,
    }));
}

function orderOf(group: string) {
  const index = GROUP_ORDER.indexOf(group);
  return index === -1 ? GROUP_ORDER.length : index;
}

export function registryDefaults(registry: PolicyRegistryEntry[]): PolicyValues {
  return Object.fromEntries(registry.map((entry) => [entry.key, entry.default_value]));
}

export function diffPolicy(
  registry: PolicyRegistryEntry[],
  from: PolicyValues,
  to: PolicyValues,
): PolicyChange[] {
  return registry
    .filter((entry) => from[entry.key] !== to[entry.key])
    .map((entry) => ({
      key: entry.key,
      label: entry.label,
      from: from[entry.key],
      to: to[entry.key],
    }));
}

/** Mirrors the database rules so the form can explain problems. The server still decides. */
export function validatePolicy(
  registry: PolicyRegistryEntry[],
  values: PolicyValues,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const entry of registry) {
    const value = values[entry.key];
    if (entry.value_type === "boolean") {
      if (typeof value !== "boolean") errors[entry.key] = "Choose on or off.";
      continue;
    }
    if (entry.value_type === "integer") {
      if (typeof value !== "number" || !Number.isInteger(value)) {
        errors[entry.key] = "Enter a whole number.";
      } else if (
        (entry.minimum !== null && value < entry.minimum) ||
        (entry.maximum !== null && value > entry.maximum)
      ) {
        errors[entry.key] = `Enter ${entry.minimum} to ${entry.maximum}.`;
      }
      continue;
    }
    if (typeof value !== "string") {
      errors[entry.key] = "Enter text.";
    } else if (
      value.trim().length < (entry.minimum ?? 0) ||
      (entry.maximum !== null && value.length > entry.maximum)
    ) {
      errors[entry.key] = `Enter ${entry.minimum} to ${entry.maximum} characters.`;
    }
  }
  if (values.fullPaymentEnabled === false && values.splitPaymentEnabled === false) {
    errors.fullPaymentEnabled = "Keep at least one payment option on.";
  } else if (values.fullPaymentEnabled === false) {
    errors.fullPaymentEnabled = "Split-only payment is not available yet. Keep full payment on.";
  }
  if (
    typeof values.financialRetentionDays === "number" &&
    typeof values.operationalRetentionDays === "number" &&
    values.financialRetentionDays < values.operationalRetentionDays
  ) {
    errors.financialRetentionDays = "Financial retention must cover operational retention.";
  }
  return errors;
}

export function commissionPercent(commissionBps: number): number {
  return commissionBps / 100;
}

export type PolicyErrorKind = "denied" | "conflict" | "invalid" | "unavailable";

export function classifyPolicyError(
  error: { code?: string; message?: string } | null | undefined,
): {
  kind: PolicyErrorKind;
  message: string;
} {
  switch (error?.code) {
    case "42501":
      return { kind: "denied", message: "Only a Super Admin can change business rules." };
    case "40001":
      return {
        kind: "conflict",
        message: "Someone else published a newer version. Reload to see it before publishing.",
      };
    case "22023":
      return { kind: "invalid", message: error?.message ?? "One of the values is not allowed." };
    default:
      return { kind: "unavailable", message: "Could not reach the server. Try again." };
  }
}
