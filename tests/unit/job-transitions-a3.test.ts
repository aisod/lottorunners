import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase, type TestUser } from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000201", email: "customer@test.local" };
const runner = { id: "00000000-0000-4000-8000-000000000202", email: "runner@test.local" };
const admin = { id: "00000000-0000-4000-8000-000000000203", email: "admin@test.local" };
let db: TestDatabase;
const base = (status: string) => ({ status, customerId: customer.email, customerEmail: customer.email, runnerId: runner.email, runnerEmail: runner.email, serviceType: "errand", estimatedFare: 50, batchStops: [{}, {}], currentStopIndex: 0 });
async function move(who: TestUser, from: string, patch: Record<string, unknown>) {
  return asUser(db, who, async () => patch.status === "pending" && patch.reason && from !== "completed"
    ? db.query("select public.release_marketplace_job('j', $1) as payload", [patch.reason])
    : db.query("update public.marketplace_jobs set payload = payload || $1::jsonb where id = 'j' returning payload", [JSON.stringify(patch)]), async () => {
    await db.query("insert into public.marketplace_jobs(id,payload) values ('j',$1::jsonb)", [JSON.stringify(patch.status === "completed" ? { ...base(from), batchStops: [{}] } : base(from))]);
  });
}
describe("A3 marketplace transitions", () => {
  beforeAll(async () => {
    db = await createMigratedDatabase();
    for (const u of [customer, runner, admin]) await createAuthUser(db, u, { roles: "customer", primary_role: "customer" });
    await db.query("update public.profiles set roles = array['admin'], primary_role = 'admin' where id = $1", [admin.id]);
    await db.query("update public.profiles set runner_status = 'approved' where id = $1", [runner.id]);
  }, 60000);
  afterAll(async () => { await db?.close(); });
  const allowed: [string, string, TestUser, Record<string, unknown>][] = [
    ["pending cancel", "pending", customer, { status: "cancelled" }],
    ["accepted en route", "accepted", runner, { status: "en_route" }],
    ["accepted cancel customer", "accepted", customer, { status: "cancelled" }],
    ["accepted cancel runner", "accepted", runner, { status: "cancelled", reason: "unable" }],
    ["accepted release", "accepted", runner, { status: "pending", reason: "unable" }],
    ["en route release", "en_route", runner, { status: "pending", reason: "unable" }],
    ["en route arrived", "en_route", runner, { status: "arrived" }],
    ["en route cancel", "en_route", customer, { status: "cancelled", reason: "change" }],
    ["arrived cancel", "arrived", customer, { status: "cancelled", reason: "change" }],
    ["arrived start", "arrived", runner, { status: "in_progress" }],
    ["next stop", "in_progress", runner, { status: "en_route", currentStopIndex: 1 }],
    ["progress cancel admin", "in_progress", admin, { status: "cancelled", reason: "safety" }],
    ["complete last stop", "in_progress", runner, { status: "completed" }],
    ["terminal admin", "completed", admin, { status: "cancelled", reason: "correction" }],
  ];
  for (const [name, from, who, patch] of allowed) it(name, async () => {
    if (name === "complete last stop") patch.currentStopIndex = 0;
    const result = await move(who, from, patch);
    expect(result.rows).toHaveLength(1);
    expect((result.rows[0] as { payload: { statusHistory: unknown[] } }).payload.statusHistory).toHaveLength(2);
  });
  const rejected: [string, string, TestUser, Record<string, unknown>][] = [
    ["owner starts", "accepted", customer, { status: "in_progress" }],
    ["runner reopens", "completed", runner, { status: "pending", reason: "x" }],
    ["customer progresses", "accepted", customer, { status: "en_route" }],
    ["release without reason", "accepted", runner, { status: "pending" }],
    ["frozen fare", "accepted", customer, { estimatedFare: 1 }],
    ["terminal edit", "completed", customer, { description: "changed" }],
  ];
  for (const [name, from, who, patch] of rejected) it(name, async () => { await expect(move(who, from, patch)).rejects.toThrow(); });
  it("accepts through the RPC", async () => {
    await asUser(db, runner, async () => { const r = await db.query("select public.accept_marketplace_job('j','Runner',null)"); expect(r.rows).toHaveLength(1); }, async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('j',$1::jsonb)", [JSON.stringify({ ...base("pending"), runnerId: null, runnerEmail: null })]); });
  });
  it("rejects a busy runner", async () => {
    await expect(asUser(db, runner, async () => db.query("select public.accept_marketplace_job('j','Runner',null)"), async () => {
      await db.query("insert into public.marketplace_jobs(id,payload) values ('busy',$1::jsonb),('j',$2::jsonb)", [JSON.stringify(base("accepted")), JSON.stringify({ ...base("pending"), runnerId: null, runnerEmail: null })]);
    })).rejects.toThrow("runner_has_active_job");
  });
});
