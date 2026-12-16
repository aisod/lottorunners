import {
  classifyPolicyError,
  type PolicyEditorState,
  type PolicyErrorKind,
  type PolicyValues,
  type PolicyVersion,
} from "@/lib/platform-policy";
import { getSupabaseClient } from "./client";
import { isSupabaseConfigured } from "./config";

export type PolicyResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: PolicyErrorKind; error: string };

async function call<T>(name: string, args?: Record<string, unknown>): Promise<PolicyResult<T>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, kind: "unavailable", error: "Supabase is not configured." };
  }
  const client = getSupabaseClient();
  if (!client) return { ok: false, kind: "unavailable", error: "Could not connect to Supabase." };
  const { data, error } = await client.rpc(name, args);
  if (error) {
    const { kind, message } = classifyPolicyError(error);
    return { ok: false, kind, error: message };
  }
  return { ok: true, data: data as T };
}

export const fetchEffectivePolicy = () => call<PolicyVersion>("get_effective_platform_policy");
export const loadPolicyEditor = () => call<PolicyEditorState>("load_platform_policy_editor");
export const fetchPolicyVersion = (version: number) =>
  call<PolicyVersion | null>("get_platform_policy_version", { p_version: version });

export const savePolicyDraft = (baseVersion: number, values: PolicyValues) =>
  call<null>("save_platform_policy_draft", { p_base_version: baseVersion, p_values: values });

export const publishPolicy = (expectedVersion: number, values: PolicyValues, reason: string) =>
  call<PolicyVersion & { correlationId: string }>("publish_platform_policy", {
    p_expected_version: expectedVersion,
    p_values: values,
    p_reason: reason,
  });

/** The only source of the company commission, in basis points. */
export async function fetchCommissionBps(): Promise<number | null> {
  const result = await fetchEffectivePolicy();
  if (!result.ok) return null;
  const bps = result.data?.values?.commissionBps;
  return typeof bps === "number" && Number.isFinite(bps) && bps >= 0 && bps <= 10000 ? bps : null;
}
