type Claim = { id: string; user_id: string; claim_id: string; step: 0 | 1 | 2 };

export type ApprovedDeletionPolicy = {
  version: string;
  freezeAccount(userId: string): Promise<void>;
  applyRetention(userId: string): Promise<void>;
  removeAuthAccount(userId: string): Promise<void>;
};

type Requests = {
  claim(version: string): Promise<Claim | undefined>;
  advance(claim: Claim): Promise<boolean>;
};

/** One idempotent policy step per lease. The policy owner provisions the runtime adapter. */
export async function processDeletionStep(requests: Requests, policy: ApprovedDeletionPolicy) {
  if (!policy.version.trim()) throw Error("Retention policy approval is required.");
  const claim = await requests.claim(policy.version);
  if (!claim) return false;
  if (claim.step === 0) await policy.freezeAccount(claim.user_id);
  if (claim.step === 1) await policy.applyRetention(claim.user_id);
  if (claim.step === 2) await policy.removeAuthAccount(claim.user_id);
  return requests.advance(claim);
}
