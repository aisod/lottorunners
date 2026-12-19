import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000911", email: "a11@test.local" };
const base = { id: "a11", customerId: customer.email, customerEmail: customer.email, serviceType: "ride", pickup: { lat: -22.56, lng: 17.08 }, dropoff: { lat: -22.55, lng: 17.08 }, distanceKm: 1.2, estimatedFare: 44.4 };
describe("A11 booking hardening", () => {
  let db: TestDatabase;
  beforeAll(async () => { db = await createMigratedDatabase(); await createAuthUser(db, customer, { roles: "customer", primary_role: "customer" }); }, 60000);
  afterAll(async () => { await db?.close(); });
  it("ignores forged server fields on creation", async () => {
    await asUser(db, customer, async () => {
      const r = await db.query<{ job: Record<string, unknown> }>("select public.create_marketplace_job($1::jsonb) job", [JSON.stringify({ ...base, status: "completed", runnerId: "attacker", businessEmail: "victim", rating: 5, pricing: {}, statusHistory: [], paymentMethod: "card", cancellationFeeCents: 999 })]);
      expect(r.rows[0].job).toMatchObject({ status: "pending", customerId: customer.email, customerEmail: customer.email, paymentMethod: "cash", cancellationFeeCents: 0, estimatedFare: 44.4 });
      expect(r.rows[0].job).not.toHaveProperty("runnerId");
      expect(r.rows[0].job).not.toHaveProperty("businessEmail");
      expect(r.rows[0].job).not.toHaveProperty("rating");
      expect(r.rows[0].job.statusHistory).toHaveLength(1);
    });
  });
  it("denies direct inserts", async () => {
    await expect(asUser(db, customer, () => db.query("insert into public.marketplace_jobs(id,payload) values ('a11',$1::jsonb)", [JSON.stringify({ ...base, status: "pending" })]))).rejects.toThrow();
  });
  it.each([["documents", 160], ["pharmacy_runs", 65.8], ["special_runs", 90], ["other", 80]])("quotes %s", async (category, fare) => {
    await asUser(db, customer, async () => { const r = await db.query<{ q: { estimatedFare: number } }>("select public.quote_marketplace_job($1::jsonb) q", [JSON.stringify({ ...base, serviceType: "errand", errandCategory: category })]); expect(r.rows[0].q.estimatedFare).toBe(fare); });
  });
  it("permits a completed job rating once", async () => {
    await asUser(db, customer, async () => {
      await db.query("update public.marketplace_jobs set payload=payload || '{\"rating\":5}'::jsonb where id='a11'");
      await expect(db.query("update public.marketplace_jobs set payload=payload || '{\"rating\":4}'::jsonb where id='a11'")).rejects.toThrow("not_allowed");
    }, async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('a11',$1::jsonb)", [JSON.stringify({ ...base, status: "completed" })]); });
  });
  it.each([["en_route", "ride", undefined, 3000], ["arrived", "truck", "medium", 85000], ["accepted", "ride", undefined, 0]])("sets cancellation fee for %s %s", async (status, serviceType, subType, cents) => {
    await asUser(db, customer, async () => {
      const r = await db.query<{ payload: { cancellationFeeCents: number } }>("update public.marketplace_jobs set payload=payload || $1::jsonb where id='a11' returning payload", [JSON.stringify({ status: "cancelled", cancellationReason: "changed plans", cancellationFeeCents: 1 })]);
      expect(r.rows[0].payload.cancellationFeeCents).toBe(cents);
    }, async () => { await db.query("insert into public.marketplace_jobs(id,payload) values ('a11',$1::jsonb)", [JSON.stringify({ ...base, status, serviceType, subType, runnerId: "runner@test.local" })]); });
  });
});
