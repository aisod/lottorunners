import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000091", email: "f1-customer@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer", primary_role: "customer" });
  await db.query("insert into marketplace_jobs(id,payload) values ($1,$2)", [
    "f1-job",
    { customerId: customer.email, status: "accepted", runnerId: "runner@example.test" },
  ]);
});
afterAll(async () => db?.close());
it("rejects a customer directly advancing an assigned job", async () => {
  await asUser(db, customer, async () => {
    await expect(
      db.query(
        "update marketplace_jobs set payload = payload || '{\"status\":\"en_route\"}'::jsonb where id='f1-job'",
      ),
    ).rejects.toThrow("invalid_transition");
  });
});
it("allows a database owner to advance a job", async () => {
  await db.query(
    "update marketplace_jobs set payload = payload || '{\"status\":\"en_route\"}'::jsonb where id='f1-job'",
  );
  expect(
    (await db.query("select payload->>'status' as status from marketplace_jobs where id='f1-job'"))
      .rows,
  ).toEqual([{ status: "en_route" }]);
});
