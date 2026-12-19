import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000301", email: "customer-a10@test.local" };
const runner = { id: "00000000-0000-4000-8000-000000000302", email: "runner-a10@test.local" };
let db: TestDatabase;
const job = (status: string) => ({ status, customerId: customer.email, customerEmail: customer.email, runnerId: runner.email, runnerEmail: runner.email });
const insert = async (status: string): Promise<void> => { await db.query("insert into public.marketplace_jobs(id,payload) values ('rating-job',$1::jsonb)", [JSON.stringify(job(status))]); };
const patch = (value: object) => db.query("update public.marketplace_jobs set payload = payload || $1::jsonb where id = 'rating-job' returning payload", [JSON.stringify(value)]);

describe("A10 rating and completion regressions", () => {
  beforeAll(async () => {
    db = await createMigratedDatabase();
    for (const user of [customer, runner]) await createAuthUser(db, user, { roles: "customer", primary_role: "customer" });
  }, 60000);
  afterAll(async () => { await db?.close(); });
  it("allows the customer to rate once with a comment and time", async () => {
    await asUser(db, customer, async () => {
      const result = await patch({ rating: 5, ratingComment: "Thanks", ratedAt: 123 });
      expect(result.rows).toHaveLength(1);
      await expect(patch({ rating: 4 })).rejects.toThrow("not_allowed");
    }, () => insert("completed"));
  });
  for (const rating of [0, 6, 2.5, "5", null]) {
    it(`rejects invalid rating ${String(rating)}`, async () => {
      await expect(asUser(db, customer, () => patch({ rating }), () => insert("completed"))).rejects.toThrow("not_allowed");
    });
  }
  it("rejects rating before completion", async () => {
    await expect(asUser(db, customer, () => patch({ rating: 5 }), () => insert("in_progress"))).rejects.toThrow("not_allowed");
  });
  it("rejects rating with unrelated changes", async () => {
    await expect(asUser(db, customer, () => patch({ rating: 5, description: "changed" }), () => insert("completed"))).rejects.toThrow("not_allowed");
  });
  it("rejects a runner rating the job", async () => {
    await expect(asUser(db, runner, () => patch({ rating: 5 }), () => insert("completed"))).rejects.toThrow("not_allowed");
  });
  it("still rejects completion before the final stop without proof", async () => {
    await expect(asUser(db, runner, () => patch({ status: "completed" }), async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('rating-job',$1::jsonb)", [JSON.stringify({ ...job("in_progress"), batchStops: [{}, {}], currentStopIndex: 0 })]); })).rejects.toThrow("invalid_transition");
  });
});
