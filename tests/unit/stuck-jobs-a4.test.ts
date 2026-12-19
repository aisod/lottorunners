import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asServiceRole, asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const runner = { id: "00000000-0000-4000-8000-000000000301", email: "a4runner@test.local" };
const admin = { id: "00000000-0000-4000-8000-000000000302", email: "a4admin@test.local" };
const other = { id: "00000000-0000-4000-8000-000000000303", email: "a4other@test.local" };
let db: TestDatabase;
const job = (status: string, extra = {}) => JSON.stringify({ status, customerEmail: "customer@test.local", customerId: "customer@test.local", ...extra });
async function seed(payload: string) { await db.query("insert into public.marketplace_jobs(id,payload) values ('a4', $1::jsonb)", [payload]); }

describe("A4 stuck jobs", () => {
  beforeAll(async () => {
    db = await createMigratedDatabase();
    for (const u of [runner, admin, other]) await createAuthUser(db, u, { roles: "customer,runner", primary_role: "runner" });
    await db.query("update public.profiles set runner_status='approved', roles=array['runner'] where id in ($1,$2)", [runner.id, other.id]);
    await db.query("update public.profiles set roles=array['admin'], primary_role='admin' where id=$1", [admin.id]);
  }, 60000);
  afterAll(async () => { await db?.close(); });
  it("accepts within 30 minutes and rejects later", async () => {
    for (const [minutes, allowed] of [[29, true], [31, false]] as const) {
      const call = asUser(db, runner, () => db.query("select public.accept_marketplace_job('a4','Runner',null)"), () => seed(job("pending", { scheduledAt: Date.now() + minutes * 60000 })));
      if (allowed) await expect(call).resolves.toBeDefined(); else await expect(call).rejects.toThrow("job_not_yet_available");
    }
  });
  it("rejects a busy runner", async () => {
    await expect(asUser(db, runner, () => db.query("select public.accept_marketplace_job('a4','Runner',null)"), async () => {
      await seed(job("pending"));
      await db.query("insert into public.marketplace_jobs(id,payload) values ('busy',$1::jsonb)", [job("accepted", { runnerId: runner.email, runnerEmail: runner.email })]);
    })).rejects.toThrow("runner_has_active_job");
  });
  it("releases with a reason and clears the assignment", async () => {
    await asUser(db, runner, async () => {
      const r = await db.query<{ job: { status: string; runnerId?: string; statusHistory: { reason: string }[] } }>("select public.release_marketplace_job('a4','unavailable') as job");
      expect(r.rows[0].job.status).toBe("pending");
      expect(r.rows[0].job.runnerId).toBeUndefined();
      expect(r.rows[0].job.statusHistory.at(-1)?.reason).toBe("unavailable");
    }, () => seed(job("en_route", { runnerId: runner.email, runnerEmail: runner.email })));
  });
  it("denies another runner and requires a reason", async () => {
    await expect(asUser(db, other, () => db.query("select public.release_marketplace_job('a4','x')"), () => seed(job("accepted", { runnerId: runner.email })))).rejects.toThrow("not_allowed");
    await expect(asUser(db, runner, () => db.query("select public.release_marketplace_job('a4','')"), () => seed(job("accepted", { runnerId: runner.email })))).rejects.toThrow("invalid_transition");
  });
  it("lets an admin reassign a nonterminal job", async () => {
    await asUser(db, admin, async () => {
      const r = await db.query<{ job: { runnerId: string; status: string } }>("select public.admin_reassign_job('a4',$1) as job", [other.email]);
      expect(r.rows[0].job).toMatchObject({ runnerId: other.email, status: "arrived" });
    }, () => seed(job("arrived", { runnerId: runner.email })));
  });
  it("expires immediate and scheduled jobs at their respective deadlines and is idempotent", async () => {
    await asServiceRole(db, async () => {
      await db.query("insert into public.marketplace_jobs(id,payload,updated_at) values ('old',$1::jsonb,now()-interval '11 minutes'),('future',$2::jsonb,now()-interval '1 day'),('scheduled',$3::jsonb,now())", [job("pending"), job("pending", { scheduledAt: Date.now()+60000 }), job("pending", { scheduledAt: Date.now()-16*60000 })]);
      const r = await db.query<{ n: number }>("select public.expire_stale_marketplace_jobs() as n");
      expect(r.rows[0].n).toBe(2);
      const rows = await db.query<{ id: string; status: string; reason: string }>("select id,payload->>'status' status,payload->>'cancellationReason' reason from public.marketplace_jobs order by id");
      expect(rows.rows).toEqual([{ id: "future", status: "pending", reason: null }, { id: "old", status: "cancelled", reason: "no_runner" }, { id: "scheduled", status: "cancelled", reason: "no_runner" }]);
      expect((await db.query<{ n: number }>("select public.expire_stale_marketplace_jobs() as n")).rows[0].n).toBe(0);
    });
  });
});
