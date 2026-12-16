import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const buyer = { id: "00000000-0000-4000-8000-000000000172", email: "contract@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, buyer, { roles: "customer" });
});
afterAll(async () => db?.close());

async function seed() {
  const {
    rows: [route],
  } = await db.query<{ id: string }>(`
    insert into contract_routes(origin,destination,pickup_lat,pickup_lng,dropoff_lat,dropoff_lng,term_days,fare_nad,published)
    values ('A','B',-22,17,-23,18,7,10,true) returning id
  `);
  const {
    rows: [order],
  } = await db.query<{ id: string }>(
    "select id from start_product_order($1,gen_random_uuid(),'contract',$2,1,array[1,3,5],time '07:00')",
    [buyer.id, route.id],
  );
  await db.query("update product_orders set provider='mock',provider_token=id::text where id=$1", [
    order.id,
  ]);
  await db.query("select settle_product_order($1,'mock',$1::uuid::text,10)", [order.id]);
  return order.id;
}

it("allocates all 1000 cents across three dates before the scheduler runs", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await db.exec("reset role");
      const { rows } = await db.query(
        "select allocated_cents::int, state from contract_occurrences order by scheduled_at",
      );
      expect(rows).toEqual([
        { allocated_cents: 334, state: "planned" },
        { allocated_cents: 333, state: "planned" },
        { allocated_cents: 333, state: "planned" },
      ]);
    },
    async () => {
      await seed();
    },
  );
});

it.each(["paused", "cancelled"])(
  "reconciles generated jobs when the contract is %s",
  async (state) => {
    let id: string;
    await asUser(
      db,
      buyer,
      async () => {
        await db.query("select set_ride_contract_status($1,$2)", [id, state]);
        await db.exec("reset role");
        const { rows } = await db.query(`
      select o.state, j.payload->>'status' as status from contract_occurrences o
      join marketplace_jobs j on j.id=o.job_id order by o.scheduled_at
    `);
        expect(rows).toEqual([
          { state: "completed", status: "completed" },
          { state: "skipped_refundable", status: "cancelled" },
          { state: "skipped_refundable", status: "cancelled" },
        ]);
      },
      async () => {
        id = await seed();
        await db.exec(`
      select generate_contract_rides((select min(starts_on)::timestamp at time zone 'Africa/Windhoek' from ride_contracts));
      update marketplace_jobs set payload=payload || '{"status":"completed"}'
        where id=(select job_id from contract_occurrences order by scheduled_at limit 1);
    `);
      },
    );
  },
);
