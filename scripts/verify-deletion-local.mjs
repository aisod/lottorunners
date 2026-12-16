// Run on the disposable stack with bun --no-env-file scripts/verify-deletion-local.mjs.
import { randomUUID } from "node:crypto";
import {
  createLocalRemovalClient,
  localRemovalPolicy,
  localRemovalTransport,
  localRemovalUrl,
  removeClaimedAccount,
} from "../src/lib/account-removal-adapter.server.ts";

async function verify() {
  const url = localRemovalUrl(process.env.SUPABASE_URL ?? "");
  const credential = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!credential) throw new Error("The disposable stack requires a service credential.");
  const client = createLocalRemovalClient(url.href, credential);
  const email = `deletion-fixture+${randomUUID()}@example.test`;
  const { data, error } = await client.auth.admin.createUser({ email, email_confirm: true });
  if (error || !data.user) throw new Error("Synthetic Auth account could not be created.");
  const userId = data.user.id;

  for (const [bucket, name] of [
    ["uploads", `${userId}/synthetic.txt`],
    ["booking-chat-photos", `${randomUUID()}/${userId}/${randomUUID()}.jpg`],
  ]) {
    const fileType = bucket === "uploads" ? "text/plain" : "image/jpeg";
    const result = await client.storage
      .from(bucket)
      .upload(name, new Uint8Array([255, 216, 255, 217]), {
        contentType: fileType,
      });
    if (result.error) throw new Error("Synthetic storage fixture could not be created.");
  }

  // Seed only this new fixture's final-step lease. Leave shared requests alone.
  const claim = { id: randomUUID(), user_id: userId, claim_id: randomUUID(), step: 2 };
  const { error: requestError } = await client.from("account_deletion_requests").insert({
    ...claim,
    claim_until: new Date(Date.now() + 600_000).toISOString(),
    status: "cleanup_running",
    policy_version: localRemovalPolicy,
  });
  if (requestError) throw new Error("Synthetic deletion lease could not be created.");

  const transport = localRemovalTransport(client);
  if ((await transport.listStorage(claim)).length !== 2 || (await transport.verify(claim))) {
    throw new Error("The verifier did not detect the seeded account and storage.");
  }
  await removeClaimedAccount(claim, transport);
  const closed = await client
    .from("account_deletion_requests")
    .select("status,step")
    .eq("id", claim.id)
    .single();
  if (
    closed.error ||
    closed.data.status !== "account_removed_retention_pending" ||
    closed.data.step !== 3
  ) {
    throw new Error("The verified case did not advance.");
  }
  console.log("Synthetic account removal verified.");
}

await verify().catch(() => {
  console.error("Synthetic account removal verification failed.");
  process.exitCode = 1;
});
