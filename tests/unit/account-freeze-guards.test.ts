import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-0000000000f1",
  email: "frozen-customer@example.test",
};
const runner = { id: "00000000-0000-4000-8000-0000000000f2", email: "frozen-runner@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer" });
  await createAuthUser(db, runner, { roles: "runner" });
});
afterAll(async () => db?.close());

it("blocks a new marketplace booking for a frozen account", async () => {
  await asUser(
    db,
    customer,
    async () => {
      await expect(
        db.query("insert into marketplace_jobs(id,payload) values('frozen-job',$1)", [
          { customerEmail: customer.email, status: "pending" },
        ]),
      ).rejects.toThrow(/frozen/i);
    },
    async () => {
      await db.query(
        "insert into account_deletion_requests(user_id,status) values($1,'freezing')",
        [customer.id],
      );
    },
  );
});

it("blocks assigning a frozen runner to an existing job", async () => {
  await asUser(
    db,
    customer,
    async () => {
      await db.exec("reset role");
      await expect(
        db.query(
          "update marketplace_jobs set payload=payload || $1::jsonb where id='unassigned-job'",
          [{ runnerId: runner.email, status: "accepted" }],
        ),
      ).rejects.toThrow(/frozen/i);
    },
    async () => {
      await db.query("insert into marketplace_jobs(id,payload) values('unassigned-job',$1)", [
        { customerEmail: customer.email, status: "pending" },
      ]);
      await db.query(
        "insert into account_deletion_requests(user_id,status) values($1,'freezing')",
        [runner.id],
      );
    },
  );
});

it("blocks a product order for a frozen account even when created by the server", async () => {
  await asUser(
    db,
    customer,
    async () => {
      await db.exec("reset role");
      const departure = (
        await db.query<{ id: string }>(
          "insert into bus_departures(origin,destination,departure_at,fare_nad,seat_count,published) values('A','B',now()+interval '1 day',10,2,true) returning id",
        )
      ).rows[0].id;
      await expect(
        db.query("select start_product_order($1,gen_random_uuid(),'bus',$2)", [
          customer.id,
          departure,
        ]),
      ).rejects.toThrow(/frozen/i);
    },
    async () => {
      await db.query(
        "insert into account_deletion_requests(user_id,status) values($1,'freezing')",
        [customer.id],
      );
    },
  );
});
