import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const runner = { id: "00000000-0000-4000-8000-000000000601", email: "offer-runner@test.local" };
const other = { id: "00000000-0000-4000-8000-000000000602", email: "offer-other@test.local" };
let db: TestDatabase;
const payload = { status: "pending", customerEmail: "private@example.test", customerPhone: "secret-phone", pickupAddress: "123 Private Street", notes: "private note", serviceType: "ride", estimatedFare: 100 };

describe("A6 private offers", () => {
  beforeAll(async () => {
    db = await createMigratedDatabase();
    for (const user of [runner, other]) await createAuthUser(db, user, { roles: "customer,runner", primary_role: "runner" });
    await db.query("update public.profiles set runner_status='approved' where id=$1", [runner.id]);
  }, 60000);
  afterAll(async () => { await db?.close(); });
  it("restricts rows and exposes only an allowlisted preview to an approved runner", async () => {
    await asUser(db, runner, async () => {
      expect((await db.query("select * from public.marketplace_jobs")).rows).toHaveLength(0);
      expect((await db.query("select * from public.fetch_marketplace_jobs_feed()")).rows).toHaveLength(0);
      const offers = (await db.query("select * from public.pending_job_offers()")).rows;
      expect(offers).toHaveLength(1);
      expect(offers[0]).toMatchObject({ id: "offer", service_type: "ride", area: null, distance_to_pickup_km: null });
      expect(JSON.stringify(offers)).not.toMatch(/private|secret|123/);
    }, async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('offer',$1::jsonb)", [JSON.stringify(payload)]); });
  });
  it("hides offers from unapproved users", async () => {
    await asUser(db, other, async () => expect((await db.query("select * from public.pending_job_offers()")).rows).toHaveLength(0),
      async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('offer',$1::jsonb)", [JSON.stringify(payload)]); });
  });
  it("expires stale jobs when the feed is read", async () => {
    await asUser(db, runner, async () => {
      const result = await db.query<{ payload: { status: string; cancellationReason: string } }>("select * from public.fetch_marketplace_jobs_feed()");
      expect(result.rows[0].payload).toMatchObject({ status: "cancelled", cancellationReason: "no_runner" });
    }, async () => { await db.query("insert into public.marketplace_jobs(id,payload,updated_at) values ('old',$1::jsonb,now()-interval '11 minutes')", [JSON.stringify({ ...payload, customerEmail: runner.email })]); });
  });
});


