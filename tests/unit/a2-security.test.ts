import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const runner = { id: "00000000-0000-4000-8000-000000000881", email: "runner-a2@test.local" };
const business = { id: "00000000-0000-4000-8000-000000000882", email: "business-a2@test.local" };

describe("A2 database security", () => {
  let db: TestDatabase;
  beforeAll(async () => {
    db = await createMigratedDatabase();
    await createAuthUser(db, runner, { roles: "customer,runner", primary_role: "runner" });
    await createAuthUser(db, business, { roles: "business", primary_role: "business" });
    await db.query("update public.profiles set runner_status = 'approved' where id = $1", [runner.id]);
  });
  afterAll(async () => { await db.close(); });

  it("removes the public read policy and direct category grant", async () => {
    const policy = await db.query<{ roles: string[] }>("select roles from pg_policies where schemaname = 'storage' and policyname = 'uploads_read'");
    expect(policy.rows[0].roles).toEqual(["authenticated"]);
    const grant = await db.query<{ allowed: boolean }>("select has_column_privilege('authenticated', 'public.profiles', 'ride_categories', 'update') as allowed");
    expect(grant.rows[0].allowed).toBe(false);
  });
  it("blocks document changes after approval", async () => {
    await asUser(db, runner, async () => {
      await expect(db.query("update public.profiles set documents = $1 where id = $2", [JSON.stringify({ license: "changed" }), runner.id])).rejects.toThrow("not_allowed");
    });
  });
  it("rejects forged ownership and removes planted business identity through server creation", async () => {
    const payload = { id: "a2-job", customerEmail: runner.email, customerId: runner.email, businessEmail: "victim@test.local", status: "pending", serviceType: "ride", pickup: { lat: -22.56, lng: 17.08 }, dropoff: { lat: -22.55, lng: 17.08 }, distanceKm: 1.2, estimatedFare: 44.4 };
    await expect(asUser(db, runner, () => db.query("select public.create_marketplace_job($1::jsonb)", [JSON.stringify({ ...payload, customerEmail: "victim@test.local", customerId: "victim@test.local" })]))).rejects.toThrow("not_allowed");
    await asUser(db, runner, async () => {
      await db.query("select public.create_marketplace_job($1::jsonb)", [JSON.stringify(payload)]);
      const result = await db.query<{ payload: Record<string, string> }>("select payload from public.marketplace_jobs where id = 'a2-job'");
      expect(result.rows[0].payload.customerEmail).toBe(runner.email);
      expect(result.rows[0].payload.customerId).toBe(runner.email);
      expect(result.rows[0].payload.businessEmail).toBeUndefined();
    });
  });
  it("allows a business batch to retain its validated identity", async () => {
    await asUser(db, business, async () => {
      const result = await db.query<{ payload: Record<string, string> }>("select payload from public.submit_business_batch($1, $2)", ["batch-key-123456", JSON.stringify({ serviceType: "ride", pickup: { lat: -22.56, lng: 17.08 }, batchStops: [{ address: "A", coord: { lat: -22.55, lng: 17.08 } }] })]);
      expect(result.rows[0].payload.businessEmail).toBe(business.email);
    });
  });
});
