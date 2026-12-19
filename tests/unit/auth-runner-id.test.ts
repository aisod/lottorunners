import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const owner = { id: "00000000-0000-4000-8000-000000000201", email: "owner@test.local" };
const attacker = { id: "00000000-0000-4000-8000-000000000202", email: "attacker@test.local" };

describe("auth_runner_id trusted identity", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createMigratedDatabase();
    await createAuthUser(db, owner, { roles: "customer" });
    await createAuthUser(db, attacker, { roles: "customer" });
    await db.query("insert into public.marketplace_jobs (id, payload) values ($1, $2::jsonb)", [
      "private-job",
      JSON.stringify({ id: "private-job", status: "completed", customerEmail: owner.email, customerId: owner.email }),
    ]);
  }, 60_000);

  afterAll(async () => { await db?.close(); });

  it("denies a forged metadata email and falls back to the caller's profile", async () => {
    await asUser(db, attacker, async () => {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: attacker.id, email: "", role: "authenticated", user_metadata: { email: owner.email } }),
      ]);
      const identity = await db.query<{ id: string }>("select public.auth_runner_id() as id");
      expect(identity.rows[0].id).toBe(attacker.email);
      const jobs = await db.query("select id from public.marketplace_jobs where id = 'private-job'");
      expect(jobs.rows).toHaveLength(0);
    });
    await asUser(db, owner, async () => {
      const jobs = await db.query("select id from public.marketplace_jobs where id = 'private-job'");
      expect(jobs.rows).toHaveLength(1);
    });
  });
});
