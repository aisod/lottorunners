import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type RemovalClaim = { id: string; user_id: string; claim_id: string; step: 2 };
type StorageObject = { bucket: string; name: string };
type RemovalTransport = {
  listStorage(claim: RemovalClaim): Promise<StorageObject[]>;
  removeStorage(object: StorageObject): Promise<void>;
  revokeSessions(claim: RemovalClaim): Promise<void>;
  deleteUser(claim: RemovalClaim): Promise<void>;
  verify(claim: RemovalClaim): Promise<boolean>;
  advance(claim: RemovalClaim): Promise<boolean>;
  fail(claim: RemovalClaim, message: string): Promise<boolean>;
};

export async function removeClaimedAccount(claim: RemovalClaim, transport: RemovalTransport) {
  let failure = "Account removal failed.";
  try {
    for (const object of await transport.listStorage(claim)) {
      await transport.removeStorage(object);
    }
    await transport.revokeSessions(claim);
    await transport.deleteUser(claim);
    failure = "Account removal verification failed.";
    if (!(await transport.verify(claim))) throw new Error(failure);
    failure = "Account removal could not advance its lease.";
    if (!(await transport.advance(claim))) throw new Error(failure);
    return true;
  } catch {
    // Error bodies from providers can include private data. Persist only the failing stage.
    if (!(await transport.fail(claim, failure).catch(() => false))) {
      throw new Error(`${failure} The retry state could not be recorded.`);
    }
    throw new Error(failure);
  }
}

export const localRemovalPolicy = "local-synthetic-removal-v1";
const localClients = new WeakSet<SupabaseClient>();

export function localRemovalUrl(value: string) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Account removal requires a disposable loopback Supabase URL.");
  }
  return url;
}

export function createLocalRemovalClient(value: string, credential: string) {
  const url = localRemovalUrl(value);
  const client = createClient(url.origin, credential, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch(input, init) {
        const target = new URL(input instanceof Request ? input.url : String(input));
        if (target.origin !== url.origin) throw new Error("Supabase request left loopback.");
        return fetch(input, { ...init, redirect: "error" });
      },
    },
  });
  localClients.add(client);
  return client;
}

export function localRemovalTransport(client: SupabaseClient): RemovalTransport {
  if (!localClients.has(client))
    throw new Error("Account removal requires a disposable local client.");
  const args = (claim: RemovalClaim) => ({
    p_id: claim.id,
    p_claim: claim.claim_id,
    p_user: claim.user_id,
  });

  return {
    async listStorage(claim) {
      const { data, error } = await client.rpc("local_account_removal_storage", args(claim));
      if (error || !Array.isArray(data)) throw new Error("Storage inventory is unavailable.");
      return data;
    },
    async removeStorage({ bucket, name }) {
      const { error } = await client.storage.from(bucket).remove([name]);
      if (error) throw new Error("Storage removal failed.");
    },
    async revokeSessions(claim) {
      const { error } = await client.rpc("local_revoke_account_removal_sessions", args(claim));
      if (error) throw new Error("Session revocation failed.");
    },
    async deleteUser(claim) {
      const { data, error } = await client.auth.admin.getUserById(claim.user_id);
      if (error?.code === "user_not_found") return;
      if (error || !data.user?.email?.match(/^deletion-fixture\+[a-f0-9-]{36}@example\.test$/)) {
        throw new Error("The account is not a local deletion fixture.");
      }
      const result = await client.auth.admin.deleteUser(claim.user_id);
      if (result.error && result.error.code !== "user_not_found")
        throw new Error("Auth removal failed.");
    },
    async verify(claim) {
      const { data, error } = await client.rpc("local_verify_account_removal", args(claim));
      return !error && data === true;
    },
    async advance(claim) {
      const { data, error } = await client.rpc("advance_account_deletion", {
        p_id: claim.id,
        p_claim: claim.claim_id,
        p_step: claim.step,
      });
      return !error && data === true;
    },
    async fail(claim, message) {
      const { data, error } = await client.rpc("fail_account_deletion", {
        p_id: claim.id,
        p_claim: claim.claim_id,
        p_error: message,
      });
      return !error && data === true;
    },
  };
}
