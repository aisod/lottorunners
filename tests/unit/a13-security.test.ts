import { afterAll, beforeAll, expect, it } from "vitest";
import { asUser, createAuthUser, createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";
const user = { id: "00000000-0000-4000-8000-000000000913", email: "a13@test.local" };
let db: TestDatabase;
beforeAll(async () => { db = await createMigratedDatabase(); await createAuthUser(db, user, { roles: "business,customer", primary_role: "business" }); }, 60000);
afterAll(async () => { await db?.close(); });
const pickup = { lat: -22.56, lng: 17.08 }, dropoff = { lat: -22.55, lng: 17.08 };
it("prices batch legs on the server and discards forged fields", async () => {
 await asUser(db, user, async () => {
  const r = await db.query<{payload: any}>("select payload from public.submit_business_batch($1,$2)", ["a13-batch-12345", JSON.stringify({ serviceType: "ride", pickup, batchStops: [{ address: "A", coord: dropoff, estimatedFare: 1 }], estimatedFare: 1, pricing: {baseFare: 1}, rating: 5 })]);
  expect(r.rows[0].payload.estimatedFare).toBeGreaterThan(30);
  expect(r.rows[0].payload.batchStops[0].estimatedFare).toBe(r.rows[0].payload.estimatedFare);
  expect(r.rows[0].payload).not.toHaveProperty("rating");
 });
});
it("revokes anonymous execution", async () => {
 for (const f of ["release_marketplace_job(text,text)", "admin_reassign_job(text,text)", "quote_marketplace_job(jsonb)", "create_marketplace_job(jsonb)"]) {
  const r = await db.query<{allowed:boolean}>("select has_function_privilege('anon', $1, 'execute') allowed", [`public.${f}`]); expect(r.rows[0].allowed).toBe(false);
 }
});
it("uses default fee when policy is missing", async () => {
 await asUser(db, user, async () => {
  const r = await db.query<{payload: {cancellationFeeCents:number}}>("update public.marketplace_jobs set payload=payload || '{\"status\":\"cancelled\",\"cancellationReason\":\"changed\"}'::jsonb where id='a13' returning payload"); expect(r.rows[0].payload.cancellationFeeCents).toBe(3000);
 }, async () => { await db.query("update public.app_config set value=(value::jsonb - 'cancellationPolicy')::text where key='marketplace_pricing'"); await db.query("insert into public.marketplace_jobs(id,payload) values ('a13',$1::jsonb)", [JSON.stringify({id:"a13",customerId:user.email,customerEmail:user.email,status:"en_route",serviceType:"ride",runnerId:"runner@test.local"})]); });
});
it("rejects external cargo photo URLs", async () => {
 await expect(asUser(db, user, () => db.query("select public.create_marketplace_job($1::jsonb)", [JSON.stringify({ id:"a13",customerId:user.email,customerEmail:user.email,serviceType:"ride",pickup,dropoff,distanceKm:1.2,estimatedFare:44.4,cargoPhotoUrls:{front:"https://example.com/image"} })]))).rejects.toThrow("not_allowed");
});
