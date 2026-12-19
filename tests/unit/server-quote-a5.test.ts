import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000211", email: "a5@test.local" };
const payload = { id: "a5-job", customerId: customer.email, customerEmail: customer.email, status: "pending", pickup: { lat: -22.56, lng: 17.08 }, dropoff: { lat: -22.55, lng: 17.08 }, distanceKm: 1.2 };
describe("server quotes", () => {
  let db: TestDatabase;
  beforeAll(async () => { db = await createMigratedDatabase(); await createAuthUser(db, customer, { roles: "customer", primary_role: "customer" }); });
  afterAll(async () => { await db.close(); });
  async function quote(extra: Record<string, unknown>) {
    return asUser(db, customer, async () => (await db.query<{ q: { estimatedFare: number } }>("select public.quote_marketplace_job($1::jsonb) q", [JSON.stringify({ ...payload, ...extra })])).rows[0].q.estimatedFare);
  }
  it.each([
    [{ serviceType: "ride" }, 44.4],
    [{ serviceType: "delivery" }, 32],
    [{ serviceType: "errand", errandCategory: "personal_shopper", basketValue: 5000 }, 269.6],
    [{ serviceType: "errand", errandCategory: "delivery" }, 45],
    [{ serviceType: "errand", errandCategory: "queue_sitting", durationMin: 31 }, 104.8],
    [{ serviceType: "truck", subType: "small", extraHelpers: 1 }, 356.4],
  ])("prices %o", async (input, expected) => { expect(await quote(input)).toBe(expected); });
  it("rejects out of range distance", async () => { await expect(quote({ serviceType: "ride", distanceKm: 10 })).rejects.toThrow("distance_out_of_range"); });
  it("rejects identical points", async () => { await expect(quote({ serviceType: "ride", dropoff: payload.pickup })).rejects.toThrow("same_pickup_destination"); });
});
