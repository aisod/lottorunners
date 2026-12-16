import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const buyer = { id: "00000000-0000-4000-8000-000000000171", email: "package@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, buyer, { roles: "customer" });
});
afterAll(async () => db?.close());

async function seed() {
  await db.exec(`
    insert into subscription_packages(id,name,price_nad,max_members,term_days,covered_service,covered_bookings)
      values ('lifecycle','Lifecycle',10,1,2,'ride',3);
  `);
  const {
    rows: [order],
  } = await db.query<{ id: string }>(
    "select id from start_product_order($1,gen_random_uuid(),'package','lifecycle')",
    [buyer.id],
  );
  await db.query("update product_orders set provider='mock',provider_token=id::text where id=$1", [
    order.id,
  ]);
  await db.query("select settle_product_order($1,'mock',$1::uuid::text,10)", [order.id]);
  for (const id of ["cancel", "complete", "late", "wrong-route", "wrong-vehicle", "outside-term"]) {
    await db.query("insert into marketplace_jobs(id,payload) values ($1,$2)", [
      id,
      {
        customerId: buyer.email,
        status: "pending",
        serviceType: "ride",
        subType: id === "wrong-vehicle" ? "Premium" : "Standard",
        pickupAddress: "A",
        dropoffAddress: id === "wrong-route" ? "C" : "B",
        ...(id === "outside-term" ? { scheduledAt: Date.now() + 3 * 86400000 } : {}),
      },
    ]);
  }
  return order.id;
}

it("reserves once under competing requests, restores before start and consumes once after expiry", async () => {
  let id: string;
  await asUser(
    db,
    buyer,
    async () => {
      const reserve = (job: string) => db.query("select use_package_booking($1,$2)", [id, job]);
      await Promise.all([reserve("cancel"), reserve("cancel")]);
      await Promise.all([reserve("complete"), reserve("complete")]);
      await reserve("late");
      await db.exec("reset role");
      const status = (job: string, state: string) =>
        db.query(
          "update marketplace_jobs set payload=payload || jsonb_build_object('status',$2::text) where id=$1",
          [job, state],
        );
      await status("cancel", "cancelled");
      await status("cancel", "cancelled");
      expect((await db.query("select package_units($1) units", [id])).rows).toEqual([{ units: 1 }]);
      await db.query("update package_entitlements set expires_at=clock_timestamp() where id=$1", [
        id,
      ]);
      await db.query("select expire_package_entitlements()");
      await Promise.all([status("complete", "completed"), status("complete", "completed")]);
      await status("late", "cancelled");
      expect(
        (
          await db.query(
            "select job_id, usage_state from package_ledger where job_id is not null order by job_id",
          )
        ).rows,
      ).toEqual([
        { job_id: "cancel", usage_state: "restored" },
        { job_id: "complete", usage_state: "consumed" },
        { job_id: "late", usage_state: "forfeited" },
      ]);
      expect((await db.query("select package_units($1) units", [id])).rows).toEqual([{ units: 0 }]);
    },
    async () => {
      id = await seed();
    },
  );
});

it("rejects jobs outside the term", async () => {
  let id: string;
  await asUser(
    db,
    buyer,
    async () => {
      await expect(db.query("select use_package_booking($1,'outside-term')", [id])).rejects.toThrow(
        /not eligible/,
      );
    },
    async () => {
      id = await seed();
    },
  );
});

it.each(["wrong-route", "wrong-vehicle"])("rejects %s against the purchased terms", async (job) => {
  let id: string;
  await asUser(
    db,
    buyer,
    async () => {
      await expect(db.query("select use_package_booking($1,$2)", [id, job])).rejects.toThrow(
        /not eligible/,
      );
    },
    async () => {
      id = await seed();
      await db.query(
        "update package_entitlements set covered_pickup_address='A', covered_dropoff_address='B', covered_vehicle_type='Standard' where id=$1",
        [id],
      );
    },
  );
});

it("requires unit allocations to sum to the paid total", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await db.exec("reset role");
      const allocation = await db.query(
        "select allocated_units, unit_cents, extra_cent_units from package_entitlements",
      );
      expect(allocation.rows).toEqual([
        { allocated_units: 3, unit_cents: 333, extra_cent_units: 1 },
      ]);
      await expect(db.exec("update package_entitlements set extra_cent_units=0")).rejects.toThrow(
        /package_allocation_matches_total/,
      );
    },
    async () => {
      await seed();
    },
  );
});
