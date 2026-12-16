import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-0000000000b1",
  email: "earnings-customer@example.test",
};
const runner = {
  id: "00000000-0000-4000-8000-0000000000b2",
  email: "earnings-runner@example.test",
};
const other = { id: "00000000-0000-4000-8000-0000000000b3", email: "earnings-other@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, runner, other])
    await createAuthUser(db, user, { roles: "customer" });
  for (const id of ["settled-job", "unpaid-job", "refunded-job"]) {
    await db.query("insert into marketplace_jobs(id,payload) values($1,$2)", [
      id,
      { customerEmail: customer.email, runnerId: runner.email, status: "completed" },
    ]);
  }
  await db.query(
    "insert into payments(job_id,customer_email,ref,payment_type,amount_nad,status,verified_at) values ('settled-job',$1,'settled-ref','full',100,'completed',now()),('refunded-job',$1,'refunded-ref','full',40,'refunded',now())",
    [customer.email],
  );
});
afterAll(async () => db?.close());

it("includes only verified, settled payments for the signed-in runner", async () => {
  await asUser(db, runner, async () => {
    await expect(db.query("select * from my_settled_runner_payments()")).rejects.toThrow(
      /permission denied/i,
    );
  });
  await asUser(db, runner, async () => {
    await db.exec("reset role");
    const rows = (
      await db.query<{ job_id: string; gross_nad: string; runner_nad: string }>(
        "select * from my_settled_runner_payments()",
      )
    ).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].job_id).toBe("settled-job");
    expect(Number(rows[0].gross_nad)).toBe(100);
    expect(Number(rows[0].runner_nad)).toBe(66.67);
    const summary = (
      await db.query<{ today_nad: string; week_nad: string; month_nad: string }>(
        "select * from my_settled_runner_summary()",
      )
    ).rows[0];
    expect(Number(summary.today_nad)).toBe(66.67);
    expect(Number(summary.week_nad)).toBe(66.67);
    expect(Number(summary.month_nad)).toBe(66.67);
  });
  await asUser(db, other, async () => {
    await db.exec("reset role");
    expect((await db.query("select * from my_settled_runner_payments()")).rows).toEqual([]);
  });
});
